const $=id=>document.getElementById(id);
const dateInput=$("selectedDate"),apiInput=$("apiBase");
let communities=[];
function iso(d){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`}
function safe(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function connection(ok,msg){$("dot").classList.toggle("on",ok);$("connection").textContent=msg}
function render(){const q=$("search").value.toLowerCase().trim(),items=communities.filter(x=>x.toLowerCase().includes(q));$("communityGrid").innerHTML=items.length?items.map(x=>`<div class="chip">${safe(x)}</div>`).join(""):'<p class="empty">No communities match your search.</p>'}
async function load(date){
 if(!date)return;
 const base=apiInput.value.trim().replace(/\/+$/,"");
 $("resultDate").textContent=date;$("result").innerHTML="<p>Looking up your market day...</p>";
 $("communityGrid").innerHTML='<p class="empty">Loading communities...</p>';
 try{
  const res=await fetch(`${base}/market-day?date=${encodeURIComponent(date)}`);
  if(!res.ok)throw new Error(`Server returned ${res.status}`);
  const data=await res.json();
  if(!data.market_day||!Array.isArray(data.communities))throw new Error("Unexpected API response");
  communities=data.communities;
  const weekday=new Date(`${data.date}T12:00:00`).toLocaleDateString("en-GB",{weekday:"long"}).toUpperCase();
  $("result").innerHTML=`<small style="color:#b9d9c8;letter-spacing:1px">ON ${weekday}</small><h2>${safe(data.market_day)}</h2><p>This is the market day for your selected date.</p><span class="pill">${data.community_count??communities.length} communities observing this market day</span>`;
  $("count").textContent=data.community_count??communities.length;
  $("subtitle").textContent=`${data.market_day} · ${new Date(`${data.date}T12:00:00`).toLocaleDateString("en-GB",{day:"numeric",month:"long",year:"numeric"})}`;
  $("search").disabled=false;$("search").value="";render();connection(true,"Backend connected");
 }catch(e){
  $("result").innerHTML=`<h2>Could not load market day</h2><p>${safe(e.message)}. Check that your backend is running, its address is correct, and CORS is enabled.</p>`;
  $("communityGrid").innerHTML='<p class="empty">Communities will appear when the backend connection is restored.</p>';
  $("count").textContent="—";$("subtitle").textContent="Waiting for backend response.";$("search").disabled=true;communities=[];connection(false,"Backend disconnected");
 }
}
dateInput.value=iso(new Date());
dateInput.addEventListener("change",()=>load(dateInput.value));
$("today").onclick=()=>{dateInput.value=iso(new Date());load(dateInput.value)};
$("tomorrow").onclick=()=>{const d=new Date();d.setDate(d.getDate()+1);dateInput.value=iso(d);load(dateInput.value)};
$("next").onclick=()=>{const d=new Date(`${dateInput.value}T12:00:00`);d.setDate(d.getDate()+1);dateInput.value=iso(d);load(dateInput.value)};
$("connect").onclick=()=>load(dateInput.value);
$("search").addEventListener("input",render);
load(dateInput.value);

// Monthly calendar enhancement. Existing date selector and community search remain intact.
const monthGrid = $("monthGrid");
const monthLabel = $("monthLabel");
let displayedMonth = new Date();
displayedMonth = new Date(displayedMonth.getFullYear(), displayedMonth.getMonth(), 1);
let selectedCalendarDate = "";
const communityPopupCache = new Map();
let popupHideTimer = null;
let popupPinned = false;
let activePopupDate = "";
const communityPopup = document.createElement("aside");
communityPopup.className = "community-date-popup";
communityPopup.id = "communityDatePopup";
communityPopup.setAttribute("role", "dialog");
communityPopup.setAttribute("aria-live", "polite");
communityPopup.hidden = true;
communityPopup.innerHTML = '<div class="community-popup-head"><div><small>COMMUNITIES OBSERVING</small><strong class="popup-date"></strong></div><button type="button" class="popup-close" aria-label="Close communities">×</button></div><div class="popup-market"></div><div class="popup-community-list"></div>';
document.body.appendChild(communityPopup);
communityPopup.querySelector(".popup-close").addEventListener("click", hideCommunityPopup);
communityPopup.addEventListener("pointerenter", () => clearTimeout(popupHideTimer));
communityPopup.addEventListener("pointerleave", schedulePopupHide);

const MARKET_CLASS = {
  "Athoewhono": "market-atho",
  "Uje": "market-uje",
  "Athoujeno": "market-athou",
  "Ewho": "market-ewho"
};

function renderMonthCalendar(payload) {
  const first = new Date(payload.year, payload.month - 1, 1);
  const offset = first.getDay(); // Sunday-first calendar
  const today = iso(new Date());
  const chosenDate = dateInput.value;
  const weekdays = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
  let markup = weekdays.map(day => `<div class="month-weekday">${day}</div>`).join("");

  for (let i = 0; i < offset; i++) {
    markup += '<div class="month-cell blank" aria-hidden="true"></div>';
  }

  for (const item of payload.days) {
    const marketClass = MARKET_CLASS[item.market_day] || "";
    const isToday = item.date === today;
    const isSelected = item.date === chosenDate;
    markup += `
      <button type="button"
        class="month-cell ${marketClass} ${isToday ? "today" : ""} ${isSelected ? "selected" : ""}"
        data-date="${item.date}"
        aria-label="${item.date}, ${item.market_day}">
        <span class="date-number">${item.day}</span>
        <span class="market-name">${item.market_day}</span>
      </button>`;
  }

  monthGrid.innerHTML = markup;
  monthLabel.textContent = `${payload.month_name} ${payload.year}`;
  monthGrid.querySelectorAll(".month-cell[data-date]").forEach(cell => {
    const selected = cell.dataset.date;
    cell.addEventListener("pointerenter", event => {
      if (event.pointerType !== "touch") showCommunityPopup(cell, selected);
    });
    cell.addEventListener("pointerleave", schedulePopupHide);
    cell.addEventListener("focus", () => showCommunityPopup(cell, selected));
    cell.addEventListener("blur", schedulePopupHide);
    cell.addEventListener("click", () => {
      dateInput.value = selected;
      selectedCalendarDate = selected;
      load(selected);
      monthGrid.querySelectorAll(".month-cell").forEach(day => day.classList.remove("selected"));
      cell.classList.add("selected");
      // On touch screens, tapping a date opens its community pop-up.
      popupPinned = true;
      showCommunityPopup(cell, selected);
    });
  });
}


async function getCommunitiesForDate(date) {
  if (communityPopupCache.has(date)) return communityPopupCache.get(date);
  const base = apiInput.value.trim().replace(/\/+$/, "");
  const response = await fetch(`${base}/market-day-communities?date=${encodeURIComponent(date)}`);
  if (!response.ok) throw new Error(`Server returned ${response.status}`);
  const data = await response.json();
  if (!data.market_day || !Array.isArray(data.communities)) {
    throw new Error("Unexpected community response");
  }
  communityPopupCache.set(date, data);
  return data;
}

function positionCommunityPopup(cell) {
  const rect = cell.getBoundingClientRect();
  const width = Math.min(310, window.innerWidth - 24);
  const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
  const estimatedHeight = Math.min(390, communityPopup.scrollHeight || 250);
  let top = rect.bottom + 8;
  if (top + estimatedHeight > window.innerHeight - 12) top = rect.top - estimatedHeight - 8;
  top = Math.max(12, Math.min(top, window.innerHeight - estimatedHeight - 12));
  communityPopup.style.width = `${width}px`;
  communityPopup.style.left = `${left}px`;
  communityPopup.style.top = `${top}px`;
}

async function showCommunityPopup(cell, date) {
  clearTimeout(popupHideTimer);
  activePopupDate = date;
  communityPopup.hidden = false;
  communityPopup.classList.add("visible");
  communityPopup.querySelector(".popup-date").textContent = new Date(`${date}T12:00:00`).toLocaleDateString("en-GB", {weekday:"short", day:"numeric", month:"long", year:"numeric"});
  communityPopup.querySelector(".popup-market").textContent = "Loading market communities…";
  communityPopup.querySelector(".popup-community-list").innerHTML = "";
  positionCommunityPopup(cell);
  try {
    const data = await getCommunitiesForDate(date);
    if (activePopupDate !== date || communityPopup.hidden) return;
    communityPopup.querySelector(".popup-market").textContent = `${data.market_day} · ${data.community_count ?? data.communities.length} communities`;
    communityPopup.querySelector(".popup-community-list").innerHTML = data.communities.map(name => `<span>${safe(name)}</span>`).join("");
    positionCommunityPopup(cell);
  } catch (error) {
    if (activePopupDate !== date) return;
    communityPopup.querySelector(".popup-market").textContent = "Could not load communities";
    communityPopup.querySelector(".popup-community-list").innerHTML = `<p>${safe(error.message)}. Check your backend connection.</p>`;
    positionCommunityPopup(cell);
  }
}

function hideCommunityPopup() {
  clearTimeout(popupHideTimer);
  popupPinned = false;
  activePopupDate = "";
  communityPopup.classList.remove("visible");
  communityPopup.hidden = true;
}

function schedulePopupHide() {
  if (popupPinned) return;
  clearTimeout(popupHideTimer);
  popupHideTimer = setTimeout(hideCommunityPopup, 220);
}

document.addEventListener("pointerdown", event => {
  if (!communityPopup.contains(event.target) && !event.target.closest(".month-cell[data-date]")) hideCommunityPopup();
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape") hideCommunityPopup();
});
window.addEventListener("scroll", () => { if (!communityPopup.hidden) hideCommunityPopup(); }, true);
window.addEventListener("resize", () => { if (!communityPopup.hidden) hideCommunityPopup(); });

async function loadMonthCalendar() {
  const base = apiInput.value.trim().replace(/\/+$/, "");
  if (!base) return;
  const year = displayedMonth.getFullYear();
  const month = displayedMonth.getMonth() + 1;
  monthGrid.innerHTML = '<div class="month-loading">Loading monthly market calendar...</div>';

  try {
    const response = await fetch(`${base}/market-calendar?year=${year}&month=${month}`);
    if (!response.ok) throw new Error(`Monthly calendar API returned ${response.status}`);
    const payload = await response.json();
    if (!Array.isArray(payload.days) || !payload.month_name) {
      throw new Error("Unexpected monthly calendar response.");
    }
    renderMonthCalendar(payload);
  } catch (error) {
    monthGrid.innerHTML = `<div class="month-loading">Unable to load month. ${safe(error.message)} Check the backend connection.</div>`;
  }
}

function changeDisplayedMonth(amount) {
  displayedMonth = new Date(displayedMonth.getFullYear(), displayedMonth.getMonth() + amount, 1);
  loadMonthCalendar();
}

$("prevMonth").addEventListener("click", () => changeDisplayedMonth(-1));
$("nextMonth").addEventListener("click", () => changeDisplayedMonth(1));
$("currentMonth").addEventListener("click", () => {
  const now = new Date();
  displayedMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  loadMonthCalendar();
});

// Refresh both the existing date lookup and the added monthly calendar on Connect.
const originalConnectHandler = $("connect").onclick;
$("connect").onclick = () => {
  if (originalConnectHandler) originalConnectHandler();
  loadMonthCalendar();
};

// Keep the calendar's selected-date border synchronized with the existing date picker.
dateInput.addEventListener("change", () => {
  monthGrid.querySelectorAll(".month-cell").forEach(cell => {
    cell.classList.toggle("selected", cell.dataset.date === dateInput.value);
  });
});

// Initial monthly calendar load, alongside the original daily lookup.
loadMonthCalendar();
