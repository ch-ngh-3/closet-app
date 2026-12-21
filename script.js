// 画面の部品を取り出しておく
const monthTitle = document.getElementById("month-title");
const calendarDays = document.getElementById("calendar-days");
const prevButton = document.getElementById("prev-button");
const nextButton = document.getElementById("next-button");

// いま表示している年と月(月は 0=1月 〜 11=12月 で数えるのがJavaScriptの決まり)
const today = new Date();
let currentYear = today.getFullYear();
let currentMonth = today.getMonth();

// 年・月・日を、データベースで使う "2026-12-22" の形の文字にする
function toDateString(year, month, date) {
  const mm = String(month + 1).padStart(2, "0");
  const dd = String(date).padStart(2, "0");
  return `${year}-${mm}-${dd}`;
}

// 指定した年・月のカレンダーを表示する
function showMonth(year, month) {
  monthTitle.textContent = `${year}年${month + 1}月`;
  calendarDays.innerHTML = ""; // 前に表示していたマスを消す

  const firstWeekday = new Date(year, month, 1).getDay(); // 1日の曜日(0=日曜)
  const daysInMonth = new Date(year, month + 1, 0).getDate(); // その月の日数(翌月の0日=今月の最終日)

  // 1日より前の空白マス
  for (let i = 0; i < firstWeekday; i++) {
    const empty = document.createElement("div");
    empty.className = "day empty";
    calendarDays.appendChild(empty);
  }

  // 日付のマス(タップすると記録パネルが開くボタン)
  for (let date = 1; date <= daysInMonth; date++) {
    const cell = document.createElement("button");
    cell.className = "day";
    cell.textContent = date;

    const dateString = toDateString(year, month, date);
    cell.addEventListener("click", () => openRecordPanel(dateString)); // record.js にある

    const weekday = (firstWeekday + date - 1) % 7;
    if (weekday === 0) cell.classList.add("sunday");
    if (weekday === 6) cell.classList.add("saturday");

    const isToday =
      year === today.getFullYear() &&
      month === today.getMonth() &&
      date === today.getDate();
    if (isToday) cell.classList.add("today");

    calendarDays.appendChild(cell);
  }
}

// 月を ±1 する。new Date に任せると「12月の次は翌年1月」も自動で計算してくれる
function changeMonth(step) {
  const next = new Date(currentYear, currentMonth + step, 1);
  currentYear = next.getFullYear();
  currentMonth = next.getMonth();
  showMonth(currentYear, currentMonth);
}

prevButton.addEventListener("click", () => changeMonth(-1));
nextButton.addEventListener("click", () => changeMonth(1));

// 最初は今月を表示
showMonth(currentYear, currentMonth);
