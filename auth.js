// ログイン・ログアウトと、画面の切り替えを担当するファイル

const loginScreen = document.getElementById("login-screen");
const calendarScreen = document.getElementById("calendar-screen");
const loginForm = document.getElementById("login-form");
const loginEmail = document.getElementById("login-email");
const loginPassword = document.getElementById("login-password");
const loginButton = document.getElementById("login-button");
const loginMessage = document.getElementById("login-message");
const logoutButton = document.getElementById("logout-button");
const loginTagline = document.getElementById("login-tagline");
const tapToOpen = document.getElementById("tap-to-open");

const DOOR_OPEN_MS = 1100; // 扉が開ききるまでの時間(style.css の動きと合わせる)

// Supabase につなぐための窓口(ほかのファイルからも使う)
let supabaseClient = null;

// 扉の状態:"form"(ログイン欄つき)・"tap"(タップで開く)・null(開いていてカレンダーが見えている)
let doorMode = null;

// 扉を閉じた状態で表示する
function showDoor(mode) {
  doorMode = mode;
  loginScreen.classList.remove("opening");
  loginScreen.classList.toggle("tap", mode === "tap");
  loginScreen.hidden = false;
  loginForm.hidden = mode !== "form";
  loginTagline.hidden = mode !== "form";
  tapToOpen.hidden = mode !== "tap";
  // ログイン済みなら、扉の後ろでカレンダーを先に表示しておく(開いたときにすぐ見えるように)
  calendarScreen.hidden = mode !== "tap";
}

// 扉を開いて、後ろのカレンダーを見せる
function openDoor() {
  if (doorMode === null) return; // もう開いている
  doorMode = null;
  calendarScreen.hidden = false;

  // 「視差効果を減らす」がオンなら、動かさずにすぐ消す
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    loginScreen.hidden = true;
    return;
  }

  loginScreen.classList.add("opening"); // style.css の動きが始まる
  setTimeout(() => {
    if (doorMode !== null) return; // 開いている途中でログアウトされたら何もしない
    loginScreen.hidden = true;
    loginScreen.classList.remove("opening");
  }, DOOR_OPEN_MS);
}

// ログイン済みのときは、扉のどこをタップしても開く
loginScreen.addEventListener("click", () => {
  if (doorMode === "tap") openDoor();
});

// うまく動かないときに、原因をログイン画面に表示する
function showSetupProblem(text) {
  showDoor("form");
  loginMessage.textContent = text;
  loginButton.disabled = true;
}

// Supabase のエラー文(英語)を日本語にする
function toJapaneseError(error) {
  if (error.message === "Invalid login credentials") {
    return "メールアドレスかパスワードが違います。";
  }
  if (error.message.includes("fetch")) {
    return "Supabase につながりませんでした。ネット接続と config.js のURLを確認してください。";
  }
  return `ログインできませんでした(${error.message})`;
}

function startAuth() {
  // 準備ができているかを順番に確認する
  if (!window.supabase) {
    showSetupProblem("Supabase のライブラリを読み込めませんでした。ネットにつながっているか確認してください。");
    return;
  }
  if (typeof SUPABASE_URL === "undefined" || !SUPABASE_URL || !SUPABASE_KEY) {
    showSetupProblem("config.js に Supabase のURLとキーが書かれていません。");
    return;
  }

  supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

  // ログイン・ログアウトが起きるたび(ページを開いたときも)に画面を切り替える
  supabaseClient.auth.onAuthStateChange((event, session) => {
    if (event === "INITIAL_SESSION") {
      // アプリを開いたとき:ログイン済みなら「タップで開く」扉、まだならログイン欄つきの扉
      showDoor(session ? "tap" : "form");
    } else if (event === "SIGNED_IN") {
      // ログイン欄からログインできたら、そのまま扉を開く
      // (ログイン中にも SIGNED_IN が届くことがあるので、ログイン欄を出しているときだけ)
      if (doorMode === "form") openDoor();
    } else if (event === "SIGNED_OUT") {
      clearPhotoUrlCache(); // record.js にある
      showDoor("form");
    }

    // ログインした・ログアウトしたときは、カレンダーの写真を出し直す
    // ・この中で Supabase を待つと固まることがあるので、少しあとで実行する
    // ・ページを開いた直後は script.js がまだ読み込まれていないことがある。
    //   その場合は script.js が読み込まれたときに自分でカレンダーを表示するので、ここでは何もしない
    if (event === "INITIAL_SESSION" || event === "SIGNED_IN" || event === "SIGNED_OUT") {
      setTimeout(() => {
        if (typeof refreshCalendar === "function") refreshCalendar(); // script.js にある
      }, 0);
    }
  });

  // ログインボタンを押したとき
  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault(); // ページの再読み込みを止める
    loginButton.disabled = true;
    loginMessage.textContent = "";

    const { error } = await supabaseClient.auth.signInWithPassword({
      email: loginEmail.value,
      password: loginPassword.value,
    });

    loginButton.disabled = false;
    if (error) {
      loginMessage.textContent = toJapaneseError(error);
    } else {
      loginPassword.value = ""; // 入力したパスワードを画面から消しておく
    }
  });

  // ログアウトボタンを押したとき
  logoutButton.addEventListener("click", async () => {
    await supabaseClient.auth.signOut();
  });
}

startAuth();
