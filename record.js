// 記録パネル:その日の写真とメモを読み込む・保存する・削除する

const PHOTO_BUCKET = "outfit-photos"; // Supabase の写真置き場の名前
const PHOTO_MAX_SIZE = 1080; // 写真の長い辺をこのピクセル数まで縮める
const THUMB_MAX_SIZE = 240; // カレンダーのマス用の小さい写真の長い辺
const PHOTO_QUALITY = 0.7; // JPEG の画質(0〜1)
const URL_LIFETIME = 60 * 60 * 24; // 写真を見るための特別なURLの有効期間(秒)=1日

const recordPanel = document.getElementById("record-panel");
const recordTitle = document.getElementById("record-title");
const recordClose = document.getElementById("record-close");
const photoInput = document.getElementById("photo-input");
const photoPreview = document.getElementById("photo-preview");
const photoPlaceholder = document.getElementById("photo-placeholder");
const memoInput = document.getElementById("memo-input");
const recordMessage = document.getElementById("record-message");
const recordSave = document.getElementById("record-save");
const recordDelete = document.getElementById("record-delete");

let openDate = null; // いま開いている日付("2026-12-22" の形)
let savedRecord = null; // その日の保存済みの記録(なければ null)
let newPhoto = null; // 新しく選んだ写真(圧縮済み)。選んでいなければ null
let newThumb = null; // 新しく選んだ写真の小さい版(カレンダーのマス用)
let loadCount = 0; // 読み込みの順番を見分ける番号(素早く別の日を開いたとき用)

// ---------- 写真の圧縮 ----------

// 選んだ写真を、長い辺が maxSize ピクセルの JPEG に縮めて返す
async function compressImage(file, maxSize) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode(); // 写真の読み込みが終わるまで待つ

    const scale = Math.min(1, maxSize / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);

    return await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", PHOTO_QUALITY));
  } finally {
    URL.revokeObjectURL(url); // 一時的に使った場所を片付ける
  }
}

// ---------- 写真の場所とURL ----------

// 写真の場所から、小さい版の場所を作る("…/2026-12-22-123.jpg" → "…/2026-12-22-123-thumb.jpg")
function thumbPathOf(photoPath) {
  return photoPath.replace(/\.jpg$/, "-thumb.jpg");
}

// 一度もらった特別なURLを覚えておく(月を行き来するたびに写真を取り直さないため)
const photoUrlCache = new Map();

// 写真の場所のリストを渡すと、「場所 → 見るためのURL」の対応表を返す
async function getPhotoUrls(paths) {
  const missing = paths.filter((path) => !photoUrlCache.has(path));
  if (missing.length > 0) {
    const { data, error } = await supabaseClient.storage
      .from(PHOTO_BUCKET)
      .createSignedUrls(missing, URL_LIFETIME);
    if (!error) {
      for (const item of data) {
        if (!item.error) photoUrlCache.set(item.path, item.signedUrl);
      }
    }
  }
  return photoUrlCache;
}

// ログアウトしたときに、覚えたURLを忘れる
function clearPhotoUrlCache() {
  photoUrlCache.clear();
}

// その月の記録をまとめて読み込む(カレンダーのマスに写真を出すため。script.js から呼ばれる)
// 返す形:[{ date: "2026-12-22", hasMemo: true, thumbUrl: "https://…" または null }, …]
async function fetchMonthRecords(year, month) {
  if (!supabaseClient) return [];
  const { data: { session } } = await supabaseClient.auth.getSession();
  if (!session) return []; // ログインしていなければ何も出さない

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const { data, error } = await supabaseClient
    .from("outfits")
    .select("worn_on, memo, photo_path")
    .gte("worn_on", toDateString(year, month, 1))
    .lte("worn_on", toDateString(year, month, daysInMonth));
  if (error) return [];

  const thumbPaths = data.filter((r) => r.photo_path).map((r) => thumbPathOf(r.photo_path));
  const urls = await getPhotoUrls(thumbPaths);

  return data.map((r) => ({
    date: r.worn_on,
    hasMemo: r.memo !== "",
    thumbUrl: r.photo_path ? urls.get(thumbPathOf(r.photo_path)) ?? null : null,
  }));
}

// ---------- 画面の表示 ----------

function showPhoto(src) {
  photoPreview.src = src;
  photoPreview.hidden = false;
  photoPlaceholder.hidden = true;
}

function clearPhoto() {
  photoPreview.removeAttribute("src");
  photoPreview.hidden = true;
  photoPlaceholder.hidden = false;
}

// "2026-12-22" → "12月22日(火)"
function toTitle(dateString) {
  const [year, month, date] = dateString.split("-").map(Number);
  const weekday = "日月火水木金土"[new Date(year, month - 1, date).getDay()];
  return `${month}月${date}日(${weekday})の記録`;
}

// ボタンを押せる・押せないを切り替える(保存中に2回押されないように)
function setBusy(isBusy) {
  recordSave.disabled = isBusy;
  recordDelete.disabled = isBusy;
}

// ---------- パネルを開く・閉じる ----------

// 日付のマスをタップしたときに script.js から呼ばれる
async function openRecordPanel(dateString) {
  openDate = dateString;
  savedRecord = null;
  newPhoto = null;
  newThumb = null;
  photoInput.value = "";
  memoInput.value = "";
  clearPhoto();
  recordDelete.hidden = true;
  recordTitle.textContent = toTitle(dateString);
  recordMessage.textContent = "読み込み中…";
  recordPanel.hidden = false;

  const myLoad = ++loadCount;
  const { data, error } = await supabaseClient
    .from("outfits")
    .select("*")
    .eq("worn_on", dateString)
    .maybeSingle(); // 0件なら null、1件ならその記録

  if (myLoad !== loadCount) return; // 途中で別の日が開かれたら、この結果は使わない
  if (error) {
    recordMessage.textContent = `読み込めませんでした(${error.message})`;
    return;
  }

  recordMessage.textContent = "";
  if (!data) return; // まだ記録がない日

  savedRecord = data;
  memoInput.value = data.memo;
  recordDelete.hidden = false;

  if (data.photo_path) {
    // 非公開の写真なので、期限つきの特別なURLをもらって表示する
    const urls = await getPhotoUrls([data.photo_path]);
    if (myLoad !== loadCount || newPhoto) return;
    if (urls.has(data.photo_path)) {
      showPhoto(urls.get(data.photo_path));
    } else {
      recordMessage.textContent = "写真を読み込めませんでした。";
    }
  }
}

function closeRecordPanel() {
  recordPanel.hidden = true;
  openDate = null;
  loadCount++; // 読み込み途中の結果を捨てる
}

// ---------- 写真を選んだとき ----------

photoInput.addEventListener("change", async () => {
  const file = photoInput.files[0];
  if (!file) return;

  recordMessage.textContent = "写真を圧縮しています…";
  try {
    newPhoto = await compressImage(file, PHOTO_MAX_SIZE);
    newThumb = await compressImage(file, THUMB_MAX_SIZE);
    showPhoto(URL.createObjectURL(newPhoto));
    recordMessage.textContent = "";
  } catch {
    newPhoto = null;
    newThumb = null;
    recordMessage.textContent = "この写真の形式は読み込めませんでした。別の写真を選んでください。";
  }
});

// ---------- 保存 ----------

recordSave.addEventListener("click", async () => {
  const memo = memoInput.value.trim();
  if (!newPhoto && !savedRecord?.photo_path && memo === "") {
    recordMessage.textContent = "写真かメモを入れてください。";
    return;
  }

  setBusy(true);
  recordMessage.textContent = "保存しています…";

  const { data: { session } } = await supabaseClient.auth.getSession();
  if (!session) {
    recordMessage.textContent = "ログインが切れています。もう一度ログインしてください。";
    setBusy(false);
    return;
  }
  const userId = session.user.id;
  const oldPhotoPath = savedRecord?.photo_path ?? null;
  let photoPath = oldPhotoPath;

  // 1. 新しい写真があれば、写真置き場に置く(普通の大きさと、マス用の小さい版の2つ)
  //    名前に時刻を入れて、差し替えたときに古い写真が表示され続けないようにする
  if (newPhoto) {
    photoPath = `${userId}/${openDate}-${Date.now()}.jpg`;
    const bucket = supabaseClient.storage.from(PHOTO_BUCKET);
    const options = { contentType: "image/jpeg" };
    const { error: photoError } = await bucket.upload(photoPath, newPhoto, options);
    const { error: thumbError } = photoError
      ? { error: null }
      : await bucket.upload(thumbPathOf(photoPath), newThumb, options);
    const error = photoError ?? thumbError;
    if (error) {
      recordMessage.textContent = `写真を保存できませんでした(${error.message})`;
      setBusy(false);
      return;
    }
  }

  // 2. 表に記録を保存する(その日の記録がすでにあれば上書き)
  const { error } = await supabaseClient
    .from("outfits")
    .upsert(
      { user_id: userId, worn_on: openDate, memo: memo, photo_path: photoPath },
      { onConflict: "user_id,worn_on" }
    );
  if (error) {
    recordMessage.textContent = `記録を保存できませんでした(${error.message})`;
    setBusy(false);
    return;
  }

  // 3. 写真を差し替えた場合は、古い写真(普通の大きさと小さい版)を片付ける
  if (newPhoto && oldPhotoPath) {
    await supabaseClient.storage.from(PHOTO_BUCKET).remove([oldPhotoPath, thumbPathOf(oldPhotoPath)]);
  }

  setBusy(false);
  closeRecordPanel();
  refreshCalendar(); // マスの写真を新しくする(script.js にある)
});

// ---------- 削除 ----------

recordDelete.addEventListener("click", async () => {
  if (!savedRecord) return;
  if (!confirm("この日の記録(写真とメモ)を削除しますか?元に戻せません。")) return;

  setBusy(true);
  recordMessage.textContent = "削除しています…";

  const { error } = await supabaseClient.from("outfits").delete().eq("id", savedRecord.id);
  if (error) {
    recordMessage.textContent = `削除できませんでした(${error.message})`;
    setBusy(false);
    return;
  }
  if (savedRecord.photo_path) {
    const path = savedRecord.photo_path;
    await supabaseClient.storage.from(PHOTO_BUCKET).remove([path, thumbPathOf(path)]);
  }

  setBusy(false);
  closeRecordPanel();
  refreshCalendar(); // マスの写真を消す(script.js にある)
});

// ---------- 閉じる ----------

recordClose.addEventListener("click", closeRecordPanel);

// パネルの外(暗いところ)をタップしても閉じる
recordPanel.addEventListener("click", (event) => {
  if (event.target === recordPanel) closeRecordPanel();
});
