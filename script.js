// 画面の部品を取り出しておく
const monthTitle = document.getElementById("month-title");
const calendarDays = document.getElementById("calendar-days");
const prevButton = document.getElementById("prev-button");
const nextButton = document.getElementById("next-button");
const todayLabel = document.getElementById("today-label");
const addTodayButton = document.getElementById("add-today-button");

// 今日の日付。ホーム画面のアプリを開いたまま日付が変わることがあるので、あとで更新できるように let にする
let today = new Date();

// いま表示している年と月(月は 0=1月 〜 11=12月 で数えるのがJavaScriptの決まり)
let currentYear = today.getFullYear();
let currentMonth = today.getMonth();

// 看板に今日の日付を英語で出す(例:December 23, 2026)
function showTodayLabel() {
  todayLabel.textContent = today.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

// 年・月・日を、データベースで使う "2026-12-22" の形の文字にする
function toDateString(year, month, date) {
  const mm = String(month + 1).padStart(2, "0");
  const dd = String(date).padStart(2, "0");
  return `${year}-${mm}-${dd}`;
}

let renderCount = 0; // 表示の順番を見分ける番号(素早く月を切り替えたとき用)

// 指定した年・月のカレンダーを表示する
async function showMonth(year, month) {
  // 年月を英語で出す(例:December 2026)
  monthTitle.textContent = new Date(year, month, 1).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
  calendarDays.innerHTML = ""; // 前に表示していたマスを消す
  const cells = new Map(); // "2026-12-22" → その日のマス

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

    const number = document.createElement("span");
    number.className = "day-number";
    number.textContent = date;
    cell.appendChild(number);

    const dateString = toDateString(year, month, date);
    cell.addEventListener("click", () => openRecordPanel(dateString)); // record.js にある
    cells.set(dateString, cell);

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

  // 記録がある日のマスに、写真の小さい版(写真がなくメモだけなら点)を出す
  const myRender = ++renderCount;
  const records = await fetchMonthRecords(year, month); // record.js にある
  if (myRender !== renderCount) return; // 読み込み中に別の月へ移っていたら何もしない

  for (const record of records) {
    const cell = cells.get(record.date);
    if (!cell) continue;
    if (record.thumbUrl) {
      const photo = document.createElement("img");
      photo.className = "day-photo";
      photo.src = record.thumbUrl;
      photo.alt = "";
      cell.appendChild(photo);
    } else if (record.hasMemo) {
      const dot = document.createElement("span");
      dot.className = "day-memo-dot";
      cell.appendChild(dot);
    }
  }
}

// いま表示している月を表示し直す(保存・削除・ログインのあとに呼ばれる)
function refreshCalendar() {
  showMonth(currentYear, currentMonth);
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

// タブバーの + :今日の記録パネルを開く
addTodayButton.addEventListener("click", () => {
  openRecordPanel(toDateString(today.getFullYear(), today.getMonth(), today.getDate())); // record.js にある
});

// アプリに戻ってきたときに日付が変わっていたら、今日の目印と看板の日付を新しくする
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") return;
  const now = new Date();
  if (now.toDateString() === today.toDateString()) return;
  today = now;
  showTodayLabel();
  refreshCalendar();
});

// 最初は今月を表示
showTodayLabel();
showMonth(currentYear, currentMonth);
