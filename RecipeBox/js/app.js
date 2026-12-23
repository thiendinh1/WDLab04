/* =========================================================
   RecipeBox — js/app.js
   WDLab04: Quản lý sổ tay công thức nấu ăn bằng Vanilla JS
   Không dùng thư viện ngoài, tương thích ES2020+ trên trình duyệt hiện đại
   ========================================================= */

"use strict";

/* ---------- 1. Hằng số và trạng thái ứng dụng ---------- */
const DATA_URL = "data/recipes.json";
const STORAGE_KEY = "recipebox.recipes.v1";
const MEALDB_ENDPOINT = "https://www.themealdb.com/api/json/v1/1/search.php?s=";
const MAX_API_RESULTS = 8;

const ALLOWED_CATEGORIES = ["Món chính", "Món phụ", "Tráng miệng", "Đồ uống"];
const ALLOWED_CUISINES = ["Việt Nam", "Châu Á", "Châu Âu", "Khác"];
const ALLOWED_DIFFICULTIES = ["Dễ", "Vừa", "Khó"];

const CATEGORY_FALLBACK_IMAGES = {
  "Món chính": "assets/images/pho-bo.svg",
  "Món phụ": "assets/images/goi-cuon.svg",
  "Tráng miệng": "assets/images/banh-flan.svg",
  "Đồ uống": "assets/images/ca-phe-sua-da.svg",
};

const SAFE_LOCAL_IMAGE = /^assets\/images\/[a-z0-9-]+\.svg$/i;
const SAFE_INTEGER_INPUT = /^\d+$/;

let recipes = [];
let apiMealsCache = [];
let activeDialogRecipeId = null;
let toastTimer = null;

const filters = {
  keyword: "",
  category: "all",
  difficulty: "all",
  favoritesOnly: false,
  sort: "newest",
};

/* ---------- 2. Tham chiếu phần tử DOM ---------- */
const recipeGrid = document.querySelector("#recipe-grid");
const stateBox = document.querySelector("#state-box");
const resultCount = document.querySelector("#result-count");
const searchInput = document.querySelector("#search-input");
const categoryFilter = document.querySelector("#category-filter");
const difficultyFilter = document.querySelector("#difficulty-filter");
const favoritesOnlyInput = document.querySelector("#favorites-only");
const sortSelect = document.querySelector("#sort-select");
const clearFiltersBtn = document.querySelector("#clear-filters-btn");
const resetDataBtn = document.querySelector("#reset-data-btn");

const statTotal = document.querySelector("#stat-total");
const statFavorites = document.querySelector("#stat-favorites");
const statQuick = document.querySelector("#stat-quick");
const statAvgTime = document.querySelector("#stat-avg-time");

const recipeForm = document.querySelector("#recipe-form");
const recipeIdInput = document.querySelector("#recipe-id");
const nameInput = document.querySelector("#recipe-name");
const categoryInput = document.querySelector("#recipe-category");
const cuisineInput = document.querySelector("#recipe-cuisine");
const timeInput = document.querySelector("#recipe-time");
const difficultyInput = document.querySelector("#recipe-difficulty");
const servingsInput = document.querySelector("#recipe-servings");
const servingsOutput = document.querySelector("#servings-output");
const favoriteInput = document.querySelector("#recipe-favorite");
const ingredientsInput = document.querySelector("#recipe-ingredients");
const notesInput = document.querySelector("#recipe-notes");
const formTitle = document.querySelector("#form-title");
const formSubtitle = document.querySelector("#form-subtitle");
const formModeBadge = document.querySelector("#form-mode-badge");
const submitBtn = document.querySelector("#submit-btn");
const cancelBtn = document.querySelector("#cancel-btn");

const exploreForm = document.querySelector("#explore-form");
const exploreInput = document.querySelector("#explore-input");
const exploreSubmitBtn = document.querySelector("#explore-submit-btn");
const exploreState = document.querySelector("#explore-state");
const exploreList = document.querySelector("#explore-list");

const recipeDialog = document.querySelector("#recipe-dialog");
const dialogBody = document.querySelector("#dialog-body");
const dialogEditBtn = document.querySelector("#dialog-edit-btn");

const toastEl = document.querySelector("#toast");
const toastMessage = document.querySelector("#toast-message");

/* ---------- 3. Hàm tiện ích an toàn & định dạng ---------- */
function escapeHTML(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getFallbackImage(category) {
  if (Object.prototype.hasOwnProperty.call(CATEGORY_FALLBACK_IMAGES, category)) {
    return CATEGORY_FALLBACK_IMAGES[category];
  }
  return "assets/images/pho-bo.svg";
}

function getSafeRecipeImage(recipe) {
  if (typeof recipe.image === "string" && SAFE_LOCAL_IMAGE.test(recipe.image.trim())) {
    return recipe.image.trim();
  }
  return getFallbackImage(recipe.category);
}

function getSafeMealThumb(rawUrl, fallbackCategory) {
  if (typeof rawUrl !== "string" || rawUrl.trim() === "") {
    return getFallbackImage(fallbackCategory);
  }
  try {
    const parsed = new URL(rawUrl.trim());
    const validHost =
      parsed.hostname === "www.themealdb.com" ||
      parsed.hostname.endsWith(".themealdb.com");
    if (parsed.protocol === "https:" && validHost) {
      const cleanPath = parsed.pathname.replace(/\/+$/, "");
      return cleanPath.endsWith("/preview")
        ? `${parsed.origin}${cleanPath}`
        : `${parsed.origin}${cleanPath}/preview`;
    }
  } catch {
    return getFallbackImage(fallbackCategory);
  }
  return getFallbackImage(fallbackCategory);
}

function formatDuration(totalMinutes) {
  const minutes = Math.max(0, Math.round(Number(totalMinutes) || 0));
  if (minutes < 60) {
    return `${minutes} phút`;
  }
  const hours = Math.floor(minutes / 60);
  const remain = minutes % 60;
  if (remain === 0) {
    return `${hours} giờ`;
  }
  return `${hours} giờ ${remain} phút`;
}

function getDifficultyClass(difficulty) {
  switch (difficulty) {
    case "Dễ":
      return "diff-easy";
    case "Vừa":
      return "diff-medium";
    case "Khó":
      return "diff-hard";
    default:
      return "";
  }
}

function generateRecipeId() {
  const now = Date.now();
  const maxExisting = recipes.reduce(
    (max, item) => (Number.isInteger(item.id) && item.id > max ? item.id : max),
    0
  );
  return Math.max(now, maxExisting + 1);
}

function parseIngredientsText(rawText) {
  return String(rawText ?? "")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

function showToast(message, isError = false) {
  if (toastTimer !== null) {
    clearTimeout(toastTimer);
  }
  toastMessage.textContent = message;
  toastEl.classList.toggle("is-error", isError);
  toastEl.hidden = false;
  toastTimer = setTimeout(() => {
    toastEl.hidden = true;
    toastTimer = null;
  }, 3400);
}

/* ---------- 4. Lưu trữ localStorage và chuẩn hóa dữ liệu ---------- */
function normalizeRecipe(raw, fallbackId) {
  const id = Number.isInteger(raw.id) && raw.id > 0 ? raw.id : fallbackId;
  const name = String(raw.name ?? "").trim();
  const category = ALLOWED_CATEGORIES.includes(raw.category) ? raw.category : "Món chính";
  const cuisine = ALLOWED_CUISINES.includes(raw.cuisine) ? raw.cuisine : "Khác";
  const parsedTime = Math.round(Number(raw.time));
  const time = Number.isFinite(parsedTime) && parsedTime >= 1 && parsedTime <= 1440 ? parsedTime : 30;
  const difficulty = ALLOWED_DIFFICULTIES.includes(raw.difficulty) ? raw.difficulty : "Vừa";
  const parsedServings = Math.round(Number(raw.servings));
  const servings = Number.isFinite(parsedServings) && parsedServings >= 1 && parsedServings <= 10 ? parsedServings : 2;
  const favorite = Boolean(raw.favorite);
  const ingredients = Array.isArray(raw.ingredients)
    ? raw.ingredients.map((item) => String(item ?? "").trim()).filter((item) => item.length > 0)
    : [];
  const notes = typeof raw.notes === "string" ? raw.notes.trim() : "";
  const image = typeof raw.image === "string" && SAFE_LOCAL_IMAGE.test(raw.image.trim())
    ? raw.image.trim()
    : getFallbackImage(category);

  return { id, name, category, cuisine, time, difficulty, servings, favorite, ingredients, notes, image };
}

function saveRecipesToStorage() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(recipes));
  } catch (error) {
    console.error("Không thể lưu localStorage:", error);
    showToast("Trình duyệt không cho phép lưu cục bộ (localStorage).", true);
  }
}

function loadRecipesFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return false;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return false;
    recipes = parsed
      .filter((item) => item !== null && typeof item === "object")
      .map((item, idx) => normalizeRecipe(item, idx + 1))
      .filter((item) => item.name.length >= 2 && item.ingredients.length > 0);
    return true;
  } catch (error) {
    console.warn("Dữ liệu localStorage không hợp lệ, sẽ tải lại từ JSON:", error);
    return false;
  }
}

/* ---------- 5. Hiển thị trạng thái Loading / Error / Empty ---------- */
function showMainState(type, message) {
  stateBox.hidden = false;
  stateBox.className = `state-box ${type}`;
  const safeMsg = escapeHTML(message);

  if (type === "loading") {
    stateBox.innerHTML = `<div class="spinner" aria-hidden="true"></div><p>${safeMsg}</p>`;
  } else if (type === "error") {
    stateBox.innerHTML = `<p><strong>Đã xảy ra lỗi:</strong> ${safeMsg}</p><button class="btn btn-primary btn-sm" id="retry-load-btn" type="button">↻ Thử tải lại</button>`;
    const retryBtn = document.querySelector("#retry-load-btn");
    if (retryBtn) {
      retryBtn.addEventListener("click", () => {
        fetchInitialRecipes(false);
      });
    }
  } else {
    stateBox.innerHTML = `<p>${safeMsg}</p><button class="btn btn-outline btn-sm" id="empty-clear-btn" type="button">Hiển thị tất cả công thức</button>`;
    const emptyClearBtn = document.querySelector("#empty-clear-btn");
    if (emptyClearBtn) {
      emptyClearBtn.addEventListener("click", resetAllFilters);
    }
  }
}

function hideMainState() {
  stateBox.hidden = true;
  stateBox.innerHTML = "";
}

function showExploreState(type, message) {
  exploreState.hidden = false;
  exploreState.className = `state-box ${type}`;
  const safeMsg = escapeHTML(message);
  if (type === "loading") {
    exploreState.innerHTML = `<div class="spinner" aria-hidden="true"></div><p>${safeMsg}</p>`;
  } else {
    exploreState.innerHTML = `<p>${safeMsg}</p>`;
  }
}

function hideExploreState() {
  exploreState.hidden = true;
  exploreState.innerHTML = "";
}

/* ---------- 6. FR01: Tải dữ liệu JSON ban đầu bằng Fetch API ---------- */
async function fetchInitialRecipes(showSuccessToast = true) {
  showMainState("loading", "Đang tải sổ tay công thức từ data/recipes.json…");
  recipeGrid.innerHTML = "";
  resultCount.textContent = "Đang tải…";

  try {
    const res = await fetch(DATA_URL);
    if (!res.ok) {
      throw new Error(`Máy chủ phản hồi mã lỗi HTTP ${res.status}`);
    }
    const data = await res.json();
    if (!Array.isArray(data)) {
      throw new Error("Định dạng file JSON không phải là danh sách công thức.");
    }
    recipes = data
      .filter((item) => item !== null && typeof item === "object")
      .map((item, idx) => normalizeRecipe(item, idx + 1));

    saveRecipesToStorage();
    refreshUI();
    if (showSuccessToast) {
      showToast(`Đã tải ${recipes.length} công thức mẫu vào sổ tay.`);
    }
  } catch (error) {
    console.error("Lỗi tải dữ liệu công thức:", error);
    resultCount.textContent = "0 món";
    showMainState(
      "error",
      `Không tải được dữ liệu (${error.message}). Vui lòng mở qua Live Server hoặc máy chủ HTTP cục bộ và thử lại.`
    );
  }
}

/* ---------- 7. FR02–FR06: Lọc, sắp xếp, thống kê và render thẻ ---------- */
function getVisibleRecipes() {
  const keyword = filters.keyword.trim().toLowerCase();

  const filtered = recipes.filter((recipe) => {
    const matchName = recipe.name.toLowerCase().includes(keyword);
    const matchIngredient = recipe.ingredients.some((item) =>
      item.toLowerCase().includes(keyword)
    );
    const matchKeyword = keyword === "" || matchName || matchIngredient;
    const matchCategory = filters.category === "all" || recipe.category === filters.category;
    const matchDifficulty = filters.difficulty === "all" || recipe.difficulty === filters.difficulty;
    const matchFavorite = !filters.favoritesOnly || recipe.favorite === true;

    return matchKeyword && matchCategory && matchDifficulty && matchFavorite;
  });

  // Dùng spread [...] để không làm thay đổi mảng trung gian ngoài ý muốn
  const sorted = [...filtered];
  switch (filters.sort) {
    case "name":
      sorted.sort((a, b) => a.name.localeCompare(b.name, "vi"));
      break;
    case "quickest":
      sorted.sort((a, b) => a.time - b.time || a.name.localeCompare(b.name, "vi"));
      break;
    default: // newest: id lớn hơn là món được thêm sau
      sorted.sort((a, b) => b.id - a.id);
      break;
  }
  return sorted;
}

function renderStats() {
  const total = recipes.length;
  const favorites = recipes.filter((recipe) => recipe.favorite === true).length;
  const quick = recipes.filter((recipe) => recipe.time <= 30).length;
  const totalTime = recipes.reduce((sum, recipe) => sum + Number(recipe.time || 0), 0);
  const avgTime = total > 0 ? Math.round(totalTime / total) : 0;

  statTotal.textContent = String(total);
  statFavorites.textContent = String(favorites);
  statQuick.textContent = String(quick);
  statAvgTime.textContent = formatDuration(avgTime);
}

function createRecipeCardHTML(recipe) {
  const safeName = escapeHTML(recipe.name);
  const safeCategory = escapeHTML(recipe.category);
  const safeCuisine = escapeHTML(recipe.cuisine);
  const safeDifficulty = escapeHTML(recipe.difficulty);
  const safeImage = escapeHTML(getSafeRecipeImage(recipe));
  const diffClass = getDifficultyClass(recipe.difficulty);
  const favLabel = recipe.favorite
    ? `Bỏ yêu thích món ${safeName}`
    : `Thêm món ${safeName} vào yêu thích`;

  return `
    <article class="recipe-card" data-id="${recipe.id}">
      <div class="card-media">
        <img src="${safeImage}" alt="Minh họa món ${safeName}" loading="lazy" data-fallback="${escapeHTML(getFallbackImage(recipe.category))}">
        <span class="card-category-tag">${safeCategory}</span>
        <button
          class="fav-btn${recipe.favorite ? " is-fav" : ""}"
          type="button"
          data-action="favorite"
          aria-pressed="${recipe.favorite ? "true" : "false"}"
          aria-label="${favLabel}"
          title="${favLabel}"
        >${recipe.favorite ? "♥" : "♡"}</button>
      </div>
      <div class="card-body">
        <p class="card-cuisine">${safeCuisine}</p>
        <h3 class="card-title">${safeName}</h3>
        <div class="card-meta">
          <span class="meta-pill">⏱ ${escapeHTML(formatDuration(recipe.time))}</span>
          <span class="meta-pill ${diffClass}">${safeDifficulty}</span>
        </div>
        <p class="card-footer-info">${recipe.ingredients.length} nguyên liệu · ${recipe.servings} khẩu phần</p>
      </div>
      <div class="card-actions">
        <button type="button" data-action="detail">Chi tiết</button>
        <button type="button" data-action="edit">Sửa</button>
        <button type="button" data-action="delete">Xóa</button>
      </div>
    </article>`;
}

function renderRecipes() {
  const visible = getVisibleRecipes();
  resultCount.textContent = `${visible.length}/${recipes.length} món`;

  if (recipes.length === 0) {
    recipeGrid.innerHTML = "";
    showMainState("empty", "Sổ tay của bạn chưa có công thức nào. Hãy thêm món mới ở biểu mẫu bên dưới!");
    return;
  }

  if (visible.length === 0) {
    recipeGrid.innerHTML = "";
    showMainState("empty", "Không tìm thấy công thức nào phù hợp với bộ lọc hiện tại. Hãy thử từ khóa hoặc danh mục khác.");
    return;
  }

  hideMainState();
  recipeGrid.innerHTML = visible.map((recipe) => createRecipeCardHTML(recipe)).join("");
}

function refreshUI() {
  renderStats();
  renderRecipes();
}

function resetAllFilters() {
  filters.keyword = "";
  filters.category = "all";
  filters.difficulty = "all";
  filters.favoritesOnly = false;
  filters.sort = "newest";

  searchInput.value = "";
  difficultyFilter.value = "all";
  favoritesOnlyInput.checked = false;
  sortSelect.value = "newest";

  categoryFilter.querySelectorAll(".chip").forEach((chip) => {
    const isAll = chip.dataset.category === "all";
    chip.classList.toggle("active", isAll);
    chip.setAttribute("aria-pressed", String(isAll));
  });

  renderRecipes();
}

/* ---------- 8. FR07 & FR08: Yêu thích, hộp thoại chi tiết & xóa ---------- */
function toggleFavorite(recipeId) {
  const recipe = recipes.find((item) => item.id === recipeId);
  if (!recipe) return;

  recipe.favorite = !recipe.favorite;
  saveRecipesToStorage();
  refreshUI();
  showToast(
    recipe.favorite
      ? `Đã thêm “${recipe.name}” vào danh sách yêu thích.`
      : `Đã bỏ yêu thích “${recipe.name}”.`
  );
}

function openRecipeDialog(recipeId) {
  const recipe = recipes.find((item) => item.id === recipeId);
  if (!recipe) return;

  activeDialogRecipeId = recipe.id;
  const safeName = escapeHTML(recipe.name);
  const safeImage = escapeHTML(getSafeRecipeImage(recipe));
  const diffClass = getDifficultyClass(recipe.difficulty);
  const ingredientsHTML = recipe.ingredients
    .map((item) => `<li>${escapeHTML(item)}</li>`)
    .join("");
  const notesBlock = recipe.notes
    ? `<h3 class="dialog-section-title">Cách làm &amp; Ghi chú</h3><p class="dialog-notes">${escapeHTML(recipe.notes)}</p>`
    : "";

  dialogBody.innerHTML = `
    <div class="dialog-hero">
      <img src="${safeImage}" alt="Minh họa món ${safeName}" data-fallback="${escapeHTML(getFallbackImage(recipe.category))}">
    </div>
    <div class="dialog-content">
      <p class="eyebrow">${escapeHTML(recipe.category)} · ${escapeHTML(recipe.cuisine)}</p>
      <h2 id="dialog-title">${safeName}</h2>
      <div class="dialog-badges">
        <span class="meta-pill">⏱ ${escapeHTML(formatDuration(recipe.time))}</span>
        <span class="meta-pill ${diffClass}">Độ khó: ${escapeHTML(recipe.difficulty)}</span>
        <span class="meta-pill">Khẩu phần: ${recipe.servings} người</span>
        ${recipe.favorite ? `<span class="meta-pill diff-hard">♥ Món yêu thích</span>` : ""}
      </div>
      <h3 class="dialog-section-title">Nguyên liệu (${recipe.ingredients.length})</h3>
      <ul class="dialog-ingredients">${ingredientsHTML}</ul>
      ${notesBlock}
    </div>`;

  if (typeof recipeDialog.showModal === "function") {
    recipeDialog.showModal();
  } else {
    recipeDialog.setAttribute("open", "");
  }
}

function deleteRecipe(recipeId) {
  const recipe = recipes.find((item) => item.id === recipeId);
  if (!recipe) return;

  const confirmed = confirm(`Bạn có chắc muốn xóa công thức “${recipe.name}” khỏi sổ tay?`);
  if (!confirmed) return;

  recipes = recipes.filter((item) => item.id !== recipeId);
  if (Number(recipeIdInput.value) === recipeId) {
    resetRecipeForm();
  }
  saveRecipesToStorage();
  refreshUI();
  showToast(`Đã xóa công thức “${recipe.name}”.`);
}

/* ---------- 9. FR09–FR11: Form thêm / sửa & kiểm tra dữ liệu ---------- */
function setFieldError(fieldName, message) {
  const errorEl = recipeForm.querySelector(`[data-error-for="${fieldName}"]`);
  const inputEl = recipeForm.querySelector(`[name="${fieldName}"]`);

  if (errorEl) {
    errorEl.textContent = message;
  }
  if (inputEl) {
    inputEl.classList.toggle("is-invalid", message.length > 0);
    if (message.length > 0) {
      inputEl.setAttribute("aria-invalid", "true");
    } else {
      inputEl.removeAttribute("aria-invalid");
    }
  }
}

function clearAllFormErrors() {
  const fields = ["name", "category", "cuisine", "time", "difficulty", "servings", "ingredients"];
  fields.forEach((field) => setFieldError(field, ""));
}

function validateRecipeFormData(formData) {
  const errors = {};
  const name = String(formData.get("name") ?? "").trim();
  const category = String(formData.get("category") ?? "").trim();
  const cuisine = String(formData.get("cuisine") ?? "").trim();
  const rawTime = String(formData.get("time") ?? "").trim();
  const difficulty = String(formData.get("difficulty") ?? "").trim();
  const rawServings = String(formData.get("servings") ?? "").trim();
  const favorite = formData.get("favorite") === "on";
  const ingredients = parseIngredientsText(formData.get("ingredients"));
  const notes = String(formData.get("notes") ?? "").trim();

  if (name.length < 2) {
    errors.name = "Tên món ăn phải có ít nhất 2 ký tự.";
  }

  if (!ALLOWED_CATEGORIES.includes(category)) {
    errors.category = "Vui lòng chọn một danh mục hợp lệ.";
  }

  if (!ALLOWED_CUISINES.includes(cuisine)) {
    errors.cuisine = "Vui lòng chọn nguồn gốc ẩm thực hợp lệ.";
  }

  const parsedTime = Number(rawTime);
  if (
    rawTime === "" ||
    !SAFE_INTEGER_INPUT.test(rawTime) ||
    !Number.isInteger(parsedTime) ||
    parsedTime < 1 ||
    parsedTime > 1440
  ) {
    errors.time = "Thời gian nấu phải là số nguyên từ 1 đến 1440 phút.";
  }

  if (!ALLOWED_DIFFICULTIES.includes(difficulty)) {
    errors.difficulty = "Vui lòng chọn độ khó (Dễ, Vừa hoặc Khó).";
  }

  const parsedServings = Number(rawServings);
  if (
    rawServings === "" ||
    !SAFE_INTEGER_INPUT.test(rawServings) ||
    !Number.isInteger(parsedServings) ||
    parsedServings < 1 ||
    parsedServings > 10
  ) {
    errors.servings = "Khẩu phần phải là số nguyên từ 1 đến 10 người.";
  }

  if (ingredients.length === 0) {
    errors.ingredients = "Vui lòng nhập ít nhất 1 nguyên liệu (mỗi dòng một mục).";
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    data: {
      name,
      category,
      cuisine,
      time: parsedTime,
      difficulty,
      servings: parsedServings,
      favorite,
      ingredients,
      notes,
    },
  };
}

function resetRecipeForm() {
  recipeForm.reset();
  recipeIdInput.value = "";
  servingsInput.value = "4";
  servingsOutput.textContent = "4";
  formTitle.textContent = "Thêm công thức mới";
  formSubtitle.textContent = "Điền đầy đủ thông tin có dấu (*) để lưu món ăn vào sổ tay của bạn.";
  formModeBadge.textContent = "Chế độ thêm mới";
  formModeBadge.classList.remove("is-editing");
  submitBtn.textContent = "＋ Lưu công thức";
  clearAllFormErrors();
}

function startEditRecipe(recipeId) {
  const recipe = recipes.find((item) => item.id === recipeId);
  if (!recipe) return;

  clearAllFormErrors();
  recipeIdInput.value = String(recipe.id);
  nameInput.value = recipe.name;
  categoryInput.value = recipe.category;
  cuisineInput.value = recipe.cuisine;
  timeInput.value = String(recipe.time);
  difficultyInput.value = recipe.difficulty;
  servingsInput.value = String(recipe.servings);
  servingsOutput.textContent = String(recipe.servings);
  favoriteInput.checked = Boolean(recipe.favorite);
  ingredientsInput.value = recipe.ingredients.join("\n");
  notesInput.value = recipe.notes || "";

  formTitle.textContent = `Chỉnh sửa: ${recipe.name}`;
  formSubtitle.textContent = "Cập nhật thông tin bên dưới rồi bấm Lưu thay đổi.";
  formModeBadge.textContent = "Chế độ chỉnh sửa";
  formModeBadge.classList.add("is-editing");
  submitBtn.textContent = "✓ Lưu thay đổi";

  recipeForm.scrollIntoView({ behavior: "smooth", block: "start" });
  nameInput.focus({ preventScroll: true });
}

function handleFormSubmit(event) {
  event.preventDefault();
  clearAllFormErrors();

  const formData = new FormData(recipeForm);
  const validation = validateRecipeFormData(formData);

  if (!validation.isValid) {
    const errorEntries = Object.entries(validation.errors);
    errorEntries.forEach(([field, msg]) => setFieldError(field, msg));
    const firstInvalidField = errorEntries[0][0];
    const firstInput = recipeForm.querySelector(`[name="${firstInvalidField}"]`);
    if (firstInput) {
      firstInput.focus();
    }
    showToast("Vui lòng kiểm tra lại các trường báo lỗi trong biểu mẫu.", true);
    return;
  }

  const rawId = String(formData.get("id") ?? "").trim();
  const isEditing = rawId !== "" && SAFE_INTEGER_INPUT.test(rawId);

  if (isEditing) {
    const editId = Number(rawId);
    const existing = recipes.find((item) => item.id === editId);
    if (existing) {
      const updated = {
        ...existing,
        ...validation.data,
        image:
          SAFE_LOCAL_IMAGE.test(existing.image || "") && existing.category === validation.data.category
            ? existing.image
            : getFallbackImage(validation.data.category),
      };
      recipes = recipes.map((item) => (item.id === editId ? updated : item));
      saveRecipesToStorage();
      refreshUI();
      resetRecipeForm();
      showToast(`Đã cập nhật công thức “${updated.name}”.`);
      return;
    }
  }

  const newRecipe = {
    id: generateRecipeId(),
    ...validation.data,
    image: getFallbackImage(validation.data.category),
  };

  recipes = [newRecipe, ...recipes];
  saveRecipesToStorage();
  refreshUI();
  resetRecipeForm();
  showToast(`Đã thêm công thức mới “${newRecipe.name}”.`);
}

/* ---------- 10. FR12: Khám phá công thức từ TheMealDB API ---------- */
function extractMealIngredients(meal) {
  const list = [];
  for (let i = 1; i <= 20; i += 1) {
    const rawIngredient = meal[`strIngredient${i}`];
    if (typeof rawIngredient !== "string" || rawIngredient.trim() === "") {
      continue;
    }
    const rawMeasure = meal[`strMeasure${i}`];
    const measure = typeof rawMeasure === "string" ? rawMeasure.trim() : "";
    list.push(measure ? `${measure} ${rawIngredient.trim()}` : rawIngredient.trim());
  }
  return list;
}

function mapMealCategory(strCategory) {
  const lower = String(strCategory ?? "").trim().toLowerCase();
  if (lower === "dessert") return "Tráng miệng";
  if (lower === "starter" || lower === "side" || lower === "breakfast") return "Món phụ";
  return "Món chính";
}

function mapMealCuisine(strArea) {
  const area = String(strArea ?? "").trim().toLowerCase();
  if (area === "vietnamese") return "Việt Nam";
  const asianAreas = ["chinese", "japanese", "thai", "indian", "malaysian", "filipino", "korean"];
  const europeanAreas = ["italian", "french", "british", "spanish", "greek", "polish", "irish", "dutch", "portuguese", "croatian", "ukrainian"];
  if (asianAreas.includes(area)) return "Châu Á";
  if (europeanAreas.includes(area)) return "Châu Âu";
  return "Khác";
}

function prefillFormFromMeal(meal) {
  resetRecipeForm();
  const mappedCategory = mapMealCategory(meal.strCategory);
  const mappedCuisine = mapMealCuisine(meal.strArea);
  const mealIngredients = extractMealIngredients(meal);
  const rawInstructions = typeof meal.strInstructions === "string" ? meal.strInstructions.trim() : "";
  const conciseNotes = rawInstructions.length > 500
    ? `${rawInstructions.slice(0, 500).trim()}…`
    : rawInstructions;

  nameInput.value = String(meal.strMeal ?? "").trim();
  categoryInput.value = mappedCategory;
  cuisineInput.value = mappedCuisine;
  timeInput.value = "35";
  difficultyInput.value = "Vừa";
  servingsInput.value = "4";
  servingsOutput.textContent = "4";
  favoriteInput.checked = false;
  ingredientsInput.value = mealIngredients.join("\n");
  notesInput.value = conciseNotes
    ? `[Nguồn: TheMealDB${meal.strArea ? ` · ${meal.strArea}` : ""}]\n${conciseNotes}`
    : `[Nguồn: TheMealDB${meal.strArea ? ` · ${meal.strArea}` : ""}]`;

  formTitle.textContent = "Thêm món từ TheMealDB";
  formSubtitle.textContent = "Biểu mẫu đã được điền sẵn. Kiểm tra hoặc chỉnh sửa rồi bấm Lưu công thức.";
  recipeForm.scrollIntoView({ behavior: "smooth", block: "start" });
  nameInput.focus({ preventScroll: true });
  showToast(`Đã điền sẵn “${nameInput.value}” vào biểu mẫu thêm món.`);
}

async function searchTheMealDB(query) {
  const trimmed = query.trim();
  exploreList.innerHTML = "";
  apiMealsCache = [];

  if (trimmed === "") {
    showExploreState("error", "Vui lòng nhập từ khóa tiếng Anh (ví dụ: chicken, pasta, soup) trước khi tìm.");
    exploreInput.focus();
    return;
  }

  exploreSubmitBtn.disabled = true;
  showExploreState("loading", `Đang tìm “${trimmed}” trên TheMealDB…`);

  try {
    const url = `${MEALDB_ENDPOINT}${encodeURIComponent(trimmed)}`;
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`TheMealDB trả về mã lỗi ${res.status}`);
    }
    const data = await res.json();
    const meals = Array.isArray(data.meals) ? data.meals.slice(0, MAX_API_RESULTS) : [];

    if (meals.length === 0) {
      showExploreState("empty", `Không tìm thấy món ăn nào cho từ khóa “${trimmed}”. Hãy thử từ khóa tiếng Anh khác.`);
      return;
    }

    apiMealsCache = meals;
    hideExploreState();
    exploreList.innerHTML = meals
      .map((meal, index) => {
        const safeName = escapeHTML(meal.strMeal || "Món ăn");
        const safeArea = escapeHTML(meal.strArea || "Chưa rõ quốc gia");
        const mappedCat = mapMealCategory(meal.strCategory);
        const ingredientCount = extractMealIngredients(meal).length;
        const thumbUrl = escapeHTML(getSafeMealThumb(meal.strMealThumb, mappedCat));
        const fallbackImg = escapeHTML(getFallbackImage(mappedCat));

        return `
          <article class="explore-card">
            <div class="explore-thumb">
              <img src="${thumbUrl}" alt="Ảnh món ${safeName}" loading="lazy" data-fallback="${fallbackImg}">
            </div>
            <div class="explore-body">
              <h3>${safeName}</h3>
              <p class="explore-meta">🌍 ${safeArea} · ${ingredientCount} nguyên liệu</p>
              <button class="btn btn-outline btn-sm" type="button" data-api-index="${index}">
                ＋ Thêm qua biểu mẫu
              </button>
            </div>
          </article>`;
      })
      .join("");
  } catch (error) {
    console.error("Lỗi gọi TheMealDB:", error);
    const offlineHint = navigator.onLine === false
      ? "Thiết bị đang ngoại tuyến (offline)."
      : error.message;
    showExploreState("error", `Không thể kết nối TheMealDB (${offlineHint}). Vui lòng kiểm tra Internet và thử lại.`);
  } finally {
    exploreSubmitBtn.disabled = false;
  }
}

/* ---------- 11. Gắn sự kiện & Event Delegation ---------- */
function handleImageError(event) {
  const target = event.target;
  if (!(target instanceof HTMLImageElement)) return;
  const fallback = target.dataset.fallback;
  if (fallback && !target.dataset.fallbackApplied) {
    target.dataset.fallbackApplied = "true";
    target.src = fallback;
  }
}

function bindEvents() {
  // Tìm kiếm trực tiếp theo tên hoặc nguyên liệu
  searchInput.addEventListener("input", (event) => {
    filters.keyword = event.target.value;
    renderRecipes();
  });

  // Event delegation #1: Nhóm nút lọc danh mục
  categoryFilter.addEventListener("click", (event) => {
    const chip = event.target.closest("button.chip[data-category]");
    if (!chip) return;

    const selected = chip.dataset.category;
    filters.category = selected;
    categoryFilter.querySelectorAll(".chip").forEach((btn) => {
      const active = btn.dataset.category === selected;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    renderRecipes();
  });

  // Lọc độ khó, yêu thích và sắp xếp
  difficultyFilter.addEventListener("change", () => {
    filters.difficulty = difficultyFilter.value;
    renderRecipes();
  });

  favoritesOnlyInput.addEventListener("change", () => {
    filters.favoritesOnly = favoritesOnlyInput.checked;
    renderRecipes();
  });

  sortSelect.addEventListener("change", () => {
    filters.sort = sortSelect.value;
    renderRecipes();
  });

  clearFiltersBtn.addEventListener("click", resetAllFilters);

  // Event delegation #2: Mọi nút hành động trên các thẻ công thức
  recipeGrid.addEventListener("click", (event) => {
    const actionBtn = event.target.closest("button[data-action]");
    if (!actionBtn) return;

    const card = actionBtn.closest(".recipe-card");
    if (!card) return;
    const recipeId = Number(card.dataset.id);
    const action = actionBtn.dataset.action;

    if (action === "favorite") {
      toggleFavorite(recipeId);
    } else if (action === "detail") {
      openRecipeDialog(recipeId);
    } else if (action === "edit") {
      startEditRecipe(recipeId);
    } else if (action === "delete") {
      deleteRecipe(recipeId);
    }
  });

  // Nút chỉnh sửa từ trong hộp thoại chi tiết
  dialogEditBtn.addEventListener("click", () => {
    if (activeDialogRecipeId === null) return;
    const targetId = activeDialogRecipeId;
    if (recipeDialog.open) {
      recipeDialog.close();
    }
    startEditRecipe(targetId);
  });

  // Đóng dialog khi nhấn ra ngoài nền mờ
  recipeDialog.addEventListener("click", (event) => {
    if (event.target === recipeDialog) {
      recipeDialog.close();
    }
  });

  // Cập nhật live <output> cho thanh trượt khẩu phần
  servingsInput.addEventListener("input", () => {
    servingsOutput.textContent = servingsInput.value;
  });

  // Event delegation #3: Xóa thông báo lỗi ngay khi người dùng sửa trường
  recipeForm.addEventListener("input", (event) => {
    const fieldName = event.target.getAttribute("name");
    if (fieldName) {
      setFieldError(fieldName, "");
    }
  });

  recipeForm.addEventListener("change", (event) => {
    const fieldName = event.target.getAttribute("name");
    if (fieldName) {
      setFieldError(fieldName, "");
    }
  });

  recipeForm.addEventListener("submit", handleFormSubmit);

  cancelBtn.addEventListener("click", () => {
    resetRecipeForm();
    showToast("Đã làm mới biểu mẫu.");
  });

  // Khôi phục dữ liệu gốc từ recipes.json
  resetDataBtn.addEventListener("click", () => {
    const confirmed = confirm(
      "Khôi phục toàn bộ dữ liệu gốc từ data/recipes.json? Các thay đổi hiện tại trong trình duyệt sẽ bị ghi đè."
    );
    if (!confirmed) return;
    resetRecipeForm();
    resetAllFilters();
    fetchInitialRecipes(true);
  });

  // Tìm kiếm API TheMealDB
  exploreForm.addEventListener("submit", (event) => {
    event.preventDefault();
    searchTheMealDB(exploreInput.value);
  });

  // Event delegation #4: Nút thêm món từ kết quả TheMealDB
  exploreList.addEventListener("click", (event) => {
    const addBtn = event.target.closest("button[data-api-index]");
    if (!addBtn) return;

    const index = Number(addBtn.dataset.apiIndex);
    const meal = apiMealsCache[index];
    if (meal) {
      prefillFormFromMeal(meal);
    }
  });

  // Phím tắt tiện dụng: '/' focus ô tìm kiếm, 'Esc' xóa nhanh từ khóa tìm kiếm
  document.addEventListener("keydown", (event) => {
    if (recipeDialog.open) return;

    const target = event.target;
    const isTyping =
      target instanceof Element &&
      target.matches("input, textarea, select");

    if (event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey && !isTyping) {
      event.preventDefault();
      searchInput.focus();
    } else if (event.key === "Escape" && target === searchInput && searchInput.value !== "") {
      event.preventDefault();
      searchInput.value = "";
      filters.keyword = "";
      renderRecipes();
    }
  });

  // Dự phòng an toàn nếu ảnh SVG/API gặp lỗi tải (không dùng inline handler)
  recipeGrid.addEventListener("error", handleImageError, true);
  exploreList.addEventListener("error", handleImageError, true);
  recipeDialog.addEventListener("error", handleImageError, true);
}

/* ---------- 12. Khởi tạo ứng dụng ---------- */
function initApp() {
  servingsOutput.textContent = servingsInput.value;
  bindEvents();

  if (loadRecipesFromStorage()) {
    refreshUI();
  } else {
    fetchInitialRecipes(false);
  }
}

initApp();
