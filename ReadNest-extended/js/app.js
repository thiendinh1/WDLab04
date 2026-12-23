/* =========================================================
   ReadNest — app.js
   WDLab04: JavaScript, DOM, Events & API
   Mỗi khối được đánh số theo BƯỚC trong tài liệu Instruction.
   ========================================================= */

/* ---------- BƯỚC 05 · Hằng số và trạng thái ứng dụng ---------- */
const DATA_URL = "data/books.json";              // nguồn dữ liệu (file JSON cục bộ)
const STORAGE_KEY = "readnest.books";            // khóa lưu trong localStorage
const THEME_KEY = "readnest.theme";              // khóa lưu giao diện sáng/tối (F1)
const STATUS_LABELS = { want: "Muốn đọc", reading: "Đang đọc", done: "Đã đọc" };
const STATUS_ORDER = ["want", "reading", "done"];
const COVER_COLORS = ["#b5562f", "#3d6bb3", "#4f7d4a", "#c98a1d", "#7a4f9a", "#2f7d78"];
const SAFE_HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const SEARCH_DEBOUNCE_MS = 300;                  // F4
const PAGE_SIZE = 8;                             // F6
const UNDO_DURATION_MS = 5000;                   // F7

let books = [];                                  // mảng các object sách — "nguồn sự thật"
let currentPage = 1;                             // F6
let searchTimer = null;                          // F4
let undoState = null;                            // F7: { entries: [{ book, index }], timer }
const selectedIds = new Set();                   // F10
const filters = {                                // object gom mọi điều kiện lọc
  keyword: "",
  status: "all",
  category: "all",
  sort: "newest",
  yearFrom: null,                                // F5
  yearTo: null,                                  // F5
  minRating: 0,                                  // F5
};

/* ---------- BƯỚC 08 · Chọn phần tử DOM một lần, dùng nhiều lần ---------- */
const grid = document.querySelector("#book-grid");
const stateBox = document.querySelector("#state-box");
const resultCount = document.querySelector("#result-count");
const searchInput = document.querySelector("#search-input");
const searchStatus = document.querySelector("#search-status");
const themeToggle = document.querySelector("#theme-toggle");
const statusFilter = document.querySelector("#status-filter");
const categoryFilter = document.querySelector("#category-filter");
const sortSelect = document.querySelector("#sort-select");
const yearFromInput = document.querySelector("#year-from");
const yearToInput = document.querySelector("#year-to");
const minRatingFilter = document.querySelector("#min-rating-filter");
const clearFiltersBtn = document.querySelector("#clear-filters");
const yearFilterError = document.querySelector("#year-filter-error");
const categoryBars = document.querySelector("#category-bars");
const categoryStatsTotal = document.querySelector("#category-stats-total");
const pagination = document.querySelector("#pagination");
const prevPageBtn = document.querySelector("#prev-page");
const nextPageBtn = document.querySelector("#next-page");
const pageInfo = document.querySelector("#page-info");
const exportBtn = document.querySelector("#export-btn");
const importBtn = document.querySelector("#import-btn");
const importInput = document.querySelector("#import-input");
const bulkBar = document.querySelector("#bulk-bar");
const selectPageAll = document.querySelector("#select-page-all");
const bulkCount = document.querySelector("#bulk-count");
const bulkStatusSelect = document.querySelector("#bulk-status-select");
const bulkStatusBtn = document.querySelector("#bulk-status-btn");
const bulkDeleteBtn = document.querySelector("#bulk-delete-btn");
const bulkClearBtn = document.querySelector("#bulk-clear-btn");
const form = document.querySelector("#book-form");
const formTitle = document.querySelector("#form-title");
const submitBtn = document.querySelector("#submit-btn");
const ratingInput = document.querySelector("#rating");
const ratingOutput = document.querySelector("#rating-output");
const descInput = document.querySelector("#description");
const descCount = document.querySelector("#desc-count");
const dialog = document.querySelector("#book-dialog");
const dialogBody = document.querySelector("#dialog-body");
const toastBox = document.querySelector("#toast");
const toastMessage = document.querySelector("#toast-message");
const toastUndoBtn = document.querySelector("#toast-undo");

/* ---------- BƯỚC 06 · Hàm tiện ích: toán tử, điều kiện, chuỗi ---------- */
// Chống chèn HTML: mọi dữ liệu người dùng nhập / import đều đi qua hàm này trước khi vào innerHTML
function escapeHTML(text) {
  return String(text ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function safeColor(color, fallbackIndex = 0) {
  if (typeof color === "string") {
    const trimmed = color.trim();
    if (SAFE_HEX_COLOR.test(trimmed)) return trimmed;
  }
  return COVER_COLORS[Math.abs(fallbackIndex) % COVER_COLORS.length];
}

function generateUniqueId() {
  const maxId = books.reduce((max, b) => (Number.isInteger(b.id) && b.id > max ? b.id : max), 0);
  return Math.max(Date.now(), maxId + 1);
}

function getInitials(title) {
  return String(title ?? "")
    .split(" ")
    .filter((word) => word.length > 0)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join("");
}

function renderStars(rating) {
  const safeRating = Math.max(0, Math.min(5, Math.round(Number(rating) || 0)));
  if (safeRating === 0) return "Chưa chấm";
  return "★".repeat(safeRating) + "☆".repeat(5 - safeRating);
}

function getProgress(book) {
  if (book.status === "done") return 100;
  if (!book.pages || book.pages <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round(((Number(book.pagesRead) || 0) / book.pages) * 100)));
}

/* ---------- F1 · Chế độ tối có lưu trữ ---------- */
function applyTheme(theme) {
  const isDark = theme === "dark";
  if (isDark) {
    document.documentElement.dataset.theme = "dark";
  } else {
    document.documentElement.removeAttribute("data-theme");
  }
  themeToggle.setAttribute("aria-pressed", String(isDark));
  themeToggle.setAttribute(
    "aria-label",
    isDark ? "Chuyển sang chế độ sáng" : "Chuyển sang chế độ tối"
  );
  themeToggle.textContent = isDark ? "☀ Sáng" : "☾ Tối";
}

function initTheme() {
  let saved = "light";
  try {
    if (localStorage.getItem(THEME_KEY) === "dark") saved = "dark";
  } catch {
    saved = "light";
  }
  applyTheme(saved);
}

themeToggle.addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  applyTheme(next);
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch {
    // Bỏ qua nếu trình duyệt chặn localStorage
  }
});

/* ---------- BƯỚC 09 · Tạo HTML cho MỘT cuốn sách (template literal) ---------- */
function createBookCard(book, index = 0) {
  const progress = getProgress(book);
  const safePages = Math.max(0, Number(book.pages) || 0);
  const safePagesRead = Math.max(0, Math.min(safePages, Number(book.pagesRead) || 0));
  const statusKey = STATUS_ORDER.includes(book.status) ? book.status : "want";
  const isSelected = selectedIds.has(book.id);
  const coverBg = safeColor(book.color, index);
  const escapedTitle = escapeHTML(book.title);

  const progressControls = statusKey === "reading"
    ? `<div class="progress-controls">
        <button type="button" class="btn-progress" data-action="progress-add" aria-label="Cộng 10 trang cho ${escapedTitle}">+10</button>
        <input type="number" class="progress-input" data-action="progress-input" min="0" max="${safePages}" step="1" value="${safePagesRead}" inputmode="numeric" aria-label="Số trang đã đọc của ${escapedTitle}">
        <button type="button" class="btn-progress" data-action="progress-set" aria-label="Lưu số trang đã đọc cho ${escapedTitle}">Lưu</button>
      </div>`
    : "";

  return `
    <article class="book-card${isSelected ? " is-selected" : ""}" data-id="${book.id}">
      <div class="cover" style="background:${coverBg}">
        <div class="cover-top">
          <span class="badge status-${statusKey}">${STATUS_LABELS[statusKey]}</span>
          <label class="card-select" aria-label="Chọn ${escapedTitle}">
            <input type="checkbox" class="select-checkbox" data-action="select" data-id="${book.id}"${isSelected ? " checked" : ""}>
          </label>
        </div>
        <span class="cover-initials">${escapeHTML(getInitials(book.title))}</span>
      </div>
      <div class="book-body">
        <h3>${escapedTitle}</h3>
        <p class="author">${escapeHTML(book.author)} · ${book.year ? escapeHTML(book.year) : "—"}</p>
        <div class="meta">
          <span>${escapeHTML(book.category)}</span>
          <span class="stars" title="${Math.max(0, Math.min(5, Number(book.rating) || 0))}/5">${renderStars(book.rating)}</span>
        </div>
        <div class="progress" title="Tiến độ ${progress}%"><span style="width:${progress}%"></span></div>
        <p class="progress-text">${safePagesRead}/${safePages} trang (${progress}%)</p>
        ${progressControls}
      </div>
      <div class="card-actions">
        <button type="button" data-action="detail">Chi tiết</button>
        <button type="button" data-action="status">Đổi trạng thái</button>
        <button type="button" data-action="edit">Sửa</button>
        <button type="button" data-action="delete">Xóa</button>
      </div>
    </article>`;
}

/* ---------- BƯỚC 10 + 18 · Lọc, sắp xếp rồi render danh sách ---------- */
function getVisibleBooks() {
  const keyword = filters.keyword.trim().toLowerCase();
  const hasYearFilter = filters.yearFrom !== null || filters.yearTo !== null;

  const result = books.filter((book) => {
    const matchKeyword =
      book.title.toLowerCase().includes(keyword) ||
      book.author.toLowerCase().includes(keyword);
    const matchStatus = filters.status === "all" || book.status === filters.status;
    const matchCategory = filters.category === "all" || book.category === filters.category;

    let matchYear = true;
    if (hasYearFilter) {
      if (!Number.isInteger(book.year)) {
        matchYear = false;
      } else {
        const matchFrom = filters.yearFrom === null || book.year >= filters.yearFrom;
        const matchTo = filters.yearTo === null || book.year <= filters.yearTo;
        matchYear = matchFrom && matchTo;
      }
    }

    const matchRating = filters.minRating === 0 || (Number(book.rating) || 0) >= filters.minRating;
    return matchKeyword && matchStatus && matchCategory && matchYear && matchRating;
  });

  // sort() sửa trực tiếp mảng → result là mảng mới từ filter() nên an toàn
  switch (filters.sort) {
    case "title":
      result.sort((a, b) => a.title.localeCompare(b.title, "vi"));
      break;
    case "rating":
      result.sort((a, b) => b.rating - a.rating);
      break;
    case "year":
      result.sort((a, b) => (b.year || 0) - (a.year || 0));
      break;
    default: // newest: id lớn hơn = thêm sau
      result.sort((a, b) => b.id - a.id);
  }
  return result;
}

function renderPagination(totalItems, totalPages) {
  if (totalItems === 0) {
    pagination.hidden = true;
    return;
  }
  pagination.hidden = false;
  pageInfo.textContent = `Trang ${currentPage} / ${totalPages}`;
  prevPageBtn.disabled = currentPage <= 1;
  nextPageBtn.disabled = currentPage >= totalPages;
}

function renderBulkBar(pageItems) {
  if (selectedIds.size === 0) {
    bulkBar.hidden = true;
    selectPageAll.checked = false;
    selectPageAll.indeterminate = false;
    return;
  }
  bulkBar.hidden = false;
  bulkCount.textContent = `Đã chọn ${selectedIds.size} cuốn`;
  const selectedOnPage = pageItems.filter((b) => selectedIds.has(b.id)).length;
  selectPageAll.checked = pageItems.length > 0 && selectedOnPage === pageItems.length;
  selectPageAll.indeterminate = selectedOnPage > 0 && selectedOnPage < pageItems.length;
}

function renderBooks() {
  const visible = getVisibleBooks();
  const totalPages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  if (currentPage > totalPages) currentPage = totalPages;
  if (currentPage < 1) currentPage = 1;

  resultCount.textContent = `${visible.length}/${books.length} cuốn`;

  if (visible.length === 0) {
    grid.innerHTML = "";
    renderPagination(0, 1);
    renderBulkBar([]);
    showState("empty", "Không có cuốn sách nào khớp điều kiện lọc. Thử từ khóa khác nhé!");
    return;
  }
  hideState();
  const start = (currentPage - 1) * PAGE_SIZE;
  const pageItems = visible.slice(start, start + PAGE_SIZE);
  grid.innerHTML = pageItems.map((book, idx) => createBookCard(book, start + idx)).join("");
  renderPagination(visible.length, totalPages);
  renderBulkBar(pageItems);
}

/* ---------- BƯỚC 11 · Thống kê bằng reduce và cập nhật textContent ---------- */
function renderStats() {
  const total = books.length;
  const reading = books.filter((b) => b.status === "reading").length;
  const done = books.filter((b) => b.status === "done").length;
  const rated = books.filter((b) => b.rating > 0);
  const avg = rated.length
    ? rated.reduce((sum, b) => sum + b.rating, 0) / rated.length
    : 0;

  document.querySelector("#stat-total").textContent = total;
  document.querySelector("#stat-reading").textContent = reading;
  document.querySelector("#stat-done").textContent = done;
  document.querySelector("#stat-rating").textContent = avg.toFixed(1);
}

/* ---------- F9 · Biểu đồ thanh ngang theo thể loại dùng reduce ---------- */
function renderCategoryBars() {
  const total = books.length;
  categoryStatsTotal.textContent = `${total} cuốn`;

  if (total === 0) {
    categoryBars.innerHTML = `<p class="hint">Chưa có dữ liệu thể loại.</p>`;
    return;
  }

  const countMap = books.reduce((map, book) => {
    const category = (book.category || "Khác").trim() || "Khác";
    map.set(category, (map.get(category) || 0) + 1);
    return map;
  }, new Map());

  const entries = [...countMap.entries()].sort(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "vi")
  );
  const maxCount = entries.reduce((max, [, count]) => Math.max(max, count), 0);

  categoryBars.innerHTML = entries
    .map(([category, count], index) => {
      const widthPct = maxCount > 0 ? Math.round((count / maxCount) * 100) : 0;
      const sharePct = Math.round((count / total) * 100);
      const color = safeColor(COVER_COLORS[index % COVER_COLORS.length], index);
      const safeLabel = escapeHTML(category);
      return `
        <div class="category-row">
          <span class="category-label" title="${safeLabel}">${safeLabel}</span>
          <div class="category-track" role="img" aria-label="${safeLabel}: ${count} cuốn (${sharePct}%)" title="${count} cuốn (${sharePct}%)">
            <span class="category-fill" style="width:${widthPct}%; background:${color}"></span>
          </div>
          <span class="category-count">${count}</span>
        </div>`;
    })
    .join("");
}

function renderCategoryOptions() {
  // Set loại bỏ phần tử trùng; [...new Set()] đổi lại thành mảng
  const categories = [...new Set(books.map((b) => b.category))].sort((a, b) =>
    a.localeCompare(b, "vi")
  );
  categoryFilter.innerHTML =
    `<option value="all">Mọi thể loại</option>` +
    categories.map((c) => `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`).join("");
  const nextCategory = categories.includes(filters.category) ? filters.category : "all";
  filters.category = nextCategory;
  categoryFilter.value = nextCategory;
}

function pruneSelectedIds() {
  const validIds = new Set(books.map((b) => b.id));
  for (const id of selectedIds) {
    if (!validIds.has(id)) selectedIds.delete(id);
  }
}

function clearSelection() {
  selectedIds.clear();
}

function clearUndo() {
  if (undoState) {
    clearTimeout(undoState.timer);
    undoState = null;
  }
  if (!toastUndoBtn.hidden) {
    hideToast();
  }
}

// Gọi mỗi khi dữ liệu thay đổi: lưu + vẽ lại mọi phần phụ thuộc vào dữ liệu
function refresh() {
  pruneSelectedIds();
  saveBooks();
  renderCategoryOptions();
  renderStats();
  renderCategoryBars();
  renderBooks();
}

/* ---------- BƯỚC 12 · Hiển thị trạng thái: đang tải / lỗi / rỗng ---------- */
function showState(type, message) {
  stateBox.hidden = false;
  stateBox.className = `state ${type}`;
  const safeMsg = escapeHTML(message);
  if (type === "loading") {
    stateBox.innerHTML = `<div class="spinner"></div><p>${safeMsg}</p>`;
  } else if (type === "error") {
    stateBox.innerHTML = `<p>⚠ ${safeMsg}</p><button class="btn btn-primary" id="retry-btn" type="button">Thử tải lại</button>`;
    document.querySelector("#retry-btn").addEventListener("click", loadBooks);
  } else {
    stateBox.innerHTML = `<p>${safeMsg}</p>`;
  }
}

function hideState() {
  stateBox.hidden = true;
}

/* ---------- BƯỚC 13 · Fetch API: tải JSON bất đồng bộ ---------- */
async function loadBooks() {
  showState("loading", "Đang tải tủ sách…");
  grid.innerHTML = "";
  pagination.hidden = true;
  bulkBar.hidden = true;
  try {
    const res = await fetch(DATA_URL);
    if (!res.ok) {
      throw new Error(`Máy chủ trả về mã ${res.status}`);
    }
    books = await res.json();
    clearUndo();
    clearSelection();
    currentPage = 1;
    refresh();
    toast(`Đã tải ${books.length} cuốn sách từ ${DATA_URL}`);
  } catch (error) {
    console.error("Lỗi tải dữ liệu:", error);
    resultCount.textContent = "0 cuốn";
    showState("error", `Không tải được dữ liệu (${error.message}). Hãy mở trang bằng Live Server và kiểm tra đường dẫn file JSON.`);
  }
}

/* ---------- BƯỚC 14 · localStorage: dữ liệu còn nguyên sau khi tải lại trang ---------- */
function saveBooks() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(books));
}

function loadFromStorage() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved === null) return false;           // chưa từng lưu
  try {
    books = JSON.parse(saved);
    return Array.isArray(books);
  } catch {
    return false;                             // dữ liệu hỏng → tải lại từ JSON
  }
}

/* ---------- BƯỚC 15 + F4 · Tìm kiếm có debounce 300ms + Đang tìm… ---------- */
function clearPendingSearch() {
  if (searchTimer !== null) {
    clearTimeout(searchTimer);
    searchTimer = null;
  }
  searchStatus.hidden = true;
}

searchInput.addEventListener("input", (event) => {
  const value = event.target.value;
  if (value === filters.keyword && searchTimer === null) return;

  if (searchTimer !== null) clearTimeout(searchTimer);
  searchStatus.textContent = "Đang tìm…";
  searchStatus.hidden = false;
  searchTimer = setTimeout(() => {
    searchTimer = null;
    searchStatus.hidden = true;
    filters.keyword = value;
    currentPage = 1;
    renderBooks();
  }, SEARCH_DEBOUNCE_MS);
});

/* ---------- F3 · Phím tắt '/' mở tìm kiếm và 'Esc' xóa tìm kiếm ---------- */
function isEditableTarget(el) {
  if (!(el instanceof Element)) return false;
  if (el.matches("input, textarea, select")) return true;
  return Boolean(el.isContentEditable || el.closest("[contenteditable='true'], [contenteditable='']"));
}

document.addEventListener("keydown", (event) => {
  if (dialog.open) return;

  if (event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey) {
    if (isEditableTarget(event.target)) return;
    event.preventDefault();
    searchInput.focus();
    searchInput.select();
    return;
  }

  if (event.key === "Escape") {
    const inSearch = document.activeElement === searchInput || event.target === searchInput;
    if (!inSearch && isEditableTarget(event.target)) return;

    if (searchInput.value !== "" || filters.keyword !== "" || searchTimer !== null) {
      event.preventDefault();
      clearPendingSearch();
      searchInput.value = "";
      filters.keyword = "";
      currentPage = 1;
      renderBooks();
    } else if (inSearch) {
      searchInput.blur();
    }
  }
});

/* ---------- BƯỚC 16 · Sự kiện click trên nhóm nút lọc (event delegation) ---------- */
statusFilter.addEventListener("click", (event) => {
  const chip = event.target.closest(".chip");
  if (!chip) return;                          // bấm vào khoảng trống giữa các nút

  statusFilter.querySelectorAll(".chip").forEach((c) => c.classList.remove("active"));
  chip.classList.add("active");
  filters.status = chip.dataset.status;       // đọc data-status
  currentPage = 1;
  renderBooks();
});

/* ---------- BƯỚC 17 · Sự kiện change trên select ---------- */
categoryFilter.addEventListener("change", () => {
  filters.category = categoryFilter.value;
  currentPage = 1;
  renderBooks();
});

sortSelect.addEventListener("change", () => {
  filters.sort = sortSelect.value;
  currentPage = 1;
  renderBooks();
});

/* ---------- F5 · Lọc theo khoảng năm (có kiểm tra) và số sao tối thiểu ---------- */
function parseYearBound(inputEl, label, currentYear) {
  if (inputEl.validity && inputEl.validity.badInput) {
    return { valid: false, value: null, error: `${label} phải là số nguyên từ 1000 đến ${currentYear}.` };
  }
  const raw = inputEl.value.trim();
  if (raw === "") return { valid: true, value: null, error: "" };
  const num = Number(raw);
  if (!Number.isInteger(num) || num < 1000 || num > currentYear) {
    return { valid: false, value: null, error: `${label} phải là số nguyên từ 1000 đến ${currentYear}.` };
  }
  return { valid: true, value: num, error: "" };
}

function setYearError(message, fromInvalid = false, toInvalid = false) {
  yearFromInput.classList.toggle("invalid", fromInvalid);
  yearToInput.classList.toggle("invalid", toInvalid);
  yearFromInput.setAttribute("aria-invalid", String(fromInvalid));
  yearToInput.setAttribute("aria-invalid", String(toInvalid));
  if (message) {
    yearFilterError.textContent = message;
    yearFilterError.hidden = false;
  } else {
    yearFilterError.textContent = "";
    yearFilterError.hidden = true;
  }
}

function handleYearFilterChange() {
  const currentYear = new Date().getFullYear();
  const fromRes = parseYearBound(yearFromInput, "Từ năm", currentYear);
  const toRes = parseYearBound(yearToInput, "Đến năm", currentYear);

  if (!fromRes.valid || !toRes.valid) {
    setYearError(fromRes.error || toRes.error, !fromRes.valid, !toRes.valid);
    return;
  }

  if (fromRes.value !== null && toRes.value !== null && fromRes.value > toRes.value) {
    setYearError("Năm bắt đầu không được lớn hơn năm kết thúc.", true, true);
    return;
  }

  setYearError("", false, false);
  filters.yearFrom = fromRes.value;
  filters.yearTo = toRes.value;
  currentPage = 1;
  renderBooks();
}

yearFromInput.addEventListener("input", handleYearFilterChange);
yearToInput.addEventListener("input", handleYearFilterChange);

minRatingFilter.addEventListener("change", () => {
  const value = Number(minRatingFilter.value);
  filters.minRating = Number.isInteger(value) && value >= 0 && value <= 5 ? value : 0;
  currentPage = 1;
  renderBooks();
});

clearFiltersBtn.addEventListener("click", () => {
  clearPendingSearch();
  searchInput.value = "";
  filters.keyword = "";
  filters.status = "all";
  filters.category = "all";
  filters.yearFrom = null;
  filters.yearTo = null;
  filters.minRating = 0;

  statusFilter.querySelectorAll(".chip").forEach((c) => {
    c.classList.toggle("active", c.dataset.status === "all");
  });
  categoryFilter.value = "all";
  yearFromInput.value = "";
  yearToInput.value = "";
  minRatingFilter.value = "0";
  setYearError("", false, false);
  currentPage = 1;
  renderBooks();
});

/* ---------- F6 · Điều hướng phân trang ---------- */
prevPageBtn.addEventListener("click", () => {
  if (currentPage > 1) {
    currentPage -= 1;
    renderBooks();
  }
});

nextPageBtn.addEventListener("click", () => {
  const totalPages = Math.max(1, Math.ceil(getVisibleBooks().length / PAGE_SIZE));
  if (currentPage < totalPages) {
    currentPage += 1;
    renderBooks();
  }
});

/* ---------- BƯỚC 19 + F2 + F10 · Một listener cho mọi nút/checkbox trong card ---------- */
grid.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const card = button.closest(".book-card");
  if (!card) return;
  const id = Number(card.dataset.id);
  const book = books.find((b) => b.id === id);
  if (!book) return;

  const action = button.dataset.action;
  if (action === "detail") openDetail(book);
  else if (action === "status") cycleStatus(book);
  else if (action === "edit") startEdit(book);
  else if (action === "delete") deleteBook(book);
  else if (action === "progress-add") {
    updateBookPages(book, (Number(book.pagesRead) || 0) + 10);
  } else if (action === "progress-set") {
    const input = card.querySelector('input[data-action="progress-input"]');
    updateBookPages(book, input ? input.value : "");
  }
});

grid.addEventListener("change", (event) => {
  const checkbox = event.target.closest('input[data-action="select"]');
  if (!checkbox) return;

  const id = Number(checkbox.dataset.id);
  const card = checkbox.closest(".book-card");
  if (checkbox.checked) {
    selectedIds.add(id);
  } else {
    selectedIds.delete(id);
  }
  if (card) card.classList.toggle("is-selected", checkbox.checked);

  const visible = getVisibleBooks();
  const start = (currentPage - 1) * PAGE_SIZE;
  renderBulkBar(visible.slice(start, start + PAGE_SIZE));
});

grid.addEventListener("keydown", (event) => {
  if (event.key !== "Enter") return;
  const input = event.target.closest('input[data-action="progress-input"]');
  if (!input) return;
  event.preventDefault();

  const card = input.closest(".book-card");
  if (!card) return;
  const book = books.find((b) => b.id === Number(card.dataset.id));
  if (!book) return;
  updateBookPages(book, input.value);
});

/* ---------- F10 · Thao tác hàng loạt với Set ---------- */
selectPageAll.addEventListener("change", () => {
  const visible = getVisibleBooks();
  const start = (currentPage - 1) * PAGE_SIZE;
  const pageItems = visible.slice(start, start + PAGE_SIZE);
  pageItems.forEach((book) => {
    if (selectPageAll.checked) {
      selectedIds.add(book.id);
    } else {
      selectedIds.delete(book.id);
    }
  });
  renderBooks();
});

bulkClearBtn.addEventListener("click", () => {
  clearSelection();
  renderBooks();
});

bulkStatusBtn.addEventListener("click", () => {
  pruneSelectedIds();
  const nextStatus = bulkStatusSelect.value;
  if (!STATUS_ORDER.includes(nextStatus) || selectedIds.size === 0) return;

  let updated = 0;
  books.forEach((book) => {
    if (!selectedIds.has(book.id)) return;
    book.status = nextStatus;
    if (nextStatus === "done") book.pagesRead = book.pages;
    else if (nextStatus === "want") book.pagesRead = 0;
    else book.pagesRead = Math.max(0, Math.min(book.pages, Number(book.pagesRead) || 0));
    updated += 1;
  });

  clearSelection();
  refresh();
  toast(`Đã chuyển ${updated} cuốn sang “${STATUS_LABELS[nextStatus]}”`);
});

bulkDeleteBtn.addEventListener("click", () => {
  pruneSelectedIds();
  const ids = [...selectedIds];
  if (ids.length === 0) return;
  const ok = confirm(`Xóa ${ids.length} cuốn sách đã chọn khỏi tủ sách?`);
  if (!ok) return;
  deleteBooksByIds(ids);
});

/* ---------- BƯỚC 20 + F2 + F7 · Cập nhật tiến độ, trạng thái và xóa có Hoàn tác ---------- */
function updateBookPages(book, rawValue) {
  const trimmed = String(rawValue ?? "").trim();
  const parsed = Number(trimmed);
  if (trimmed === "" || !Number.isFinite(parsed)) {
    toast("Vui lòng nhập số trang hợp lệ.", true);
    renderBooks();
    return;
  }

  const maxPages = Number.isInteger(book.pages) && book.pages > 0 ? book.pages : 0;
  const clamped = Math.max(0, Math.min(maxPages, Math.round(parsed)));
  book.pagesRead = clamped;

  if (maxPages > 0 && clamped >= maxPages) {
    book.status = "done";
    book.pagesRead = maxPages;
    refresh();
    toast(`Chúc mừng! Bạn đã đọc xong “${book.title}”`);
    return;
  }

  refresh();
  toast(`“${book.title}”: ${clamped}/${maxPages} trang`);
}

function cycleStatus(book) {
  const next = STATUS_ORDER[(STATUS_ORDER.indexOf(book.status) + 1) % STATUS_ORDER.length];
  book.status = next;
  if (next === "done") book.pagesRead = book.pages;
  if (next === "want") book.pagesRead = 0;
  refresh();
  toast(`“${book.title}” → ${STATUS_LABELS[next]}`);
}

function deleteBooksByIds(idsToDelete) {
  const idSet = new Set(idsToDelete);
  const entries = [];
  books.forEach((book, index) => {
    if (idSet.has(book.id)) {
      entries.push({ book: { ...book }, index });
    }
  });
  if (entries.length === 0) return;

  idSet.forEach((id) => selectedIds.delete(id));
  books = books.filter((b) => !idSet.has(b.id));

  clearUndo();
  const message =
    entries.length === 1
      ? `Đã xóa “${entries[0].book.title}”`
      : `Đã xóa ${entries.length} cuốn sách`;

  undoState = {
    entries,
    timer: setTimeout(() => {
      undoState = null;
      if (!toastUndoBtn.hidden) hideToast();
    }, UNDO_DURATION_MS),
  };

  refresh();
  showToast(message, { undoable: true, duration: UNDO_DURATION_MS });
}

function undoDelete() {
  if (!undoState) return;
  const { entries, timer } = undoState;
  clearTimeout(timer);
  undoState = null;

  const sorted = entries.slice().sort((a, b) => a.index - b.index);
  sorted.forEach(({ book, index }) => {
    if (!books.some((b) => b.id === book.id)) {
      books.splice(Math.min(index, books.length), 0, book);
    }
  });

  refresh();
  toast(
    sorted.length === 1
      ? `Đã khôi phục “${sorted[0].book.title}”`
      : `Đã khôi phục ${sorted.length} cuốn sách`
  );
}

toastUndoBtn.addEventListener("click", undoDelete);

function deleteBook(book) {
  const ok = confirm(`Xóa “${book.title}” khỏi tủ sách?`);
  if (!ok) return;
  deleteBooksByIds([book.id]);
}

/* ---------- BƯỚC 21 · Hộp thoại chi tiết với <dialog> ---------- */
function openDetail(book) {
  const statusKey = STATUS_ORDER.includes(book.status) ? book.status : "want";
  const coverBg = safeColor(book.color);
  dialogBody.innerHTML = `
    <div class="cover" style="background:${coverBg}">
      <span class="badge status-${statusKey}">${STATUS_LABELS[statusKey]}</span>
      <span class="cover-initials">${escapeHTML(getInitials(book.title))}</span>
    </div>
    <div class="modal-content">
      <h2>${escapeHTML(book.title)}</h2>
      <dl>
        <dt>Tác giả</dt><dd>${escapeHTML(book.author)}</dd>
        <dt>Thể loại</dt><dd>${escapeHTML(book.category)}</dd>
        <dt>Năm xuất bản</dt><dd>${book.year ? escapeHTML(book.year) : "—"}</dd>
        <dt>Tiến độ</dt><dd>${Math.max(0, Number(book.pagesRead) || 0)}/${Math.max(0, Number(book.pages) || 0)} trang (${getProgress(book)}%)</dd>
        <dt>Đánh giá</dt><dd class="stars">${renderStars(book.rating)}</dd>
      </dl>
      <p>${escapeHTML(book.description || "Chưa có ghi chú.")}</p>
    </div>`;
  dialog.showModal();                         // Esc tự đóng; backdrop xử lý bên dưới
}

dialog.addEventListener("click", (event) => {
  if (event.target === dialog) dialog.close(); // bấm ra ngoài vùng nội dung
});

/* ---------- BƯỚC 23 · Phản hồi trực tiếp khi nhập: range + bộ đếm ký tự ---------- */
ratingInput.addEventListener("input", () => {
  ratingOutput.textContent = ratingInput.value;
});

descInput.addEventListener("input", () => {
  descCount.textContent = descInput.value.length;
});

/* ---------- BƯỚC 25 · Kiểm tra dữ liệu form ---------- */
function validate(data) {
  const errors = {};
  const currentYear = new Date().getFullYear();

  if (data.title.length < 2) errors.title = "Tên sách cần ít nhất 2 ký tự.";
  if (data.author === "") errors.author = "Vui lòng nhập tác giả.";
  if (data.category === "") errors.category = "Hãy chọn một thể loại.";
  if (data.year !== null && (data.year < 1000 || data.year > currentYear)) {
    errors.year = `Năm phải từ 1000 đến ${currentYear}.`;
  }
  if (!Number.isInteger(data.pages) || data.pages <= 0) {
    errors.pages = "Số trang phải là số nguyên dương.";
  }
  return errors;
}

function showErrors(errors) {
  form.querySelectorAll(".error").forEach((el) => {
    const field = el.dataset.errorFor;
    el.textContent = errors[field] || "";
    form.elements[field].classList.toggle("invalid", Boolean(errors[field]));
  });
}

// Người dùng sửa lại ô đang báo lỗi → xóa thông báo lỗi của riêng ô đó
form.addEventListener("input", (event) => {
  const field = event.target.name;
  const errorEl = form.querySelector(`[data-error-for="${field}"]`);
  if (errorEl) {
    errorEl.textContent = "";
    event.target.classList.remove("invalid");
  }
});

/* ---------- BƯỚC 24 + 26 · Sự kiện submit: thêm mới hoặc cập nhật ---------- */
form.addEventListener("submit", (event) => {
  event.preventDefault();                     // chặn tải lại trang mặc định

  const fd = new FormData(form);
  const data = {
    title: fd.get("title").trim(),
    author: fd.get("author").trim(),
    category: fd.get("category"),
    year: fd.get("year") === "" ? null : Number(fd.get("year")),
    pages: Number(fd.get("pages")),
    rating: Number(fd.get("rating")),
    status: fd.get("status"),
    description: fd.get("description").trim(),
  };

  const errors = validate(data);
  showErrors(errors);
  if (Object.keys(errors).length > 0) {
    form.querySelector(".invalid").focus();
    return;
  }

  const editingId = Number(fd.get("id"));
  if (editingId) {
    const book = books.find((b) => b.id === editingId);
    if (!book) {
      toast("Không tìm thấy sách cần cập nhật.", true);
      form.reset();
      return;
    }
    Object.assign(book, data);                // ghi đè các thuộc tính đã sửa
    book.pagesRead = Math.max(0, Math.min(book.pages, Number(book.pagesRead) || 0));
    if (book.status === "done") book.pagesRead = book.pages;
    toast(`Đã cập nhật “${book.title}”`);
  } else {
    const newBook = {
      id: generateUniqueId(),                 // id số nguyên dương không trùng
      ...data,
      pagesRead: data.status === "done" ? data.pages : 0,
      color: COVER_COLORS[books.length % COVER_COLORS.length],
    };
    books.push(newBook);
    toast(`Đã thêm “${newBook.title}” vào tủ sách`);
  }

  form.reset();                               // kích hoạt luôn sự kiện reset bên dưới
  refresh();
  document.querySelector("#shelf").scrollIntoView();
});

function startEdit(book) {
  form.elements.id.value = book.id;
  form.elements.title.value = book.title;
  form.elements.author.value = book.author;
  form.elements.category.value = book.category;
  form.elements.year.value = book.year ?? "";
  form.elements.pages.value = book.pages;
  form.elements.rating.value = book.rating;
  form.elements.status.value = book.status;   // RadioNodeList: chọn đúng radio
  form.elements.description.value = book.description || "";
  ratingOutput.textContent = book.rating;
  descCount.textContent = descInput.value.length;

  formTitle.textContent = `Sửa sách: ${book.title}`;
  submitBtn.textContent = "✓ Lưu thay đổi";
  showErrors({});
  document.querySelector("#book-form-section").scrollIntoView();
  form.elements.title.focus();
}

// Nút "Làm mới form" (type=reset) → quay về chế độ thêm mới
form.addEventListener("reset", () => {
  // reset chạy TRƯỚC khi trình duyệt xóa giá trị → chờ một nhịp rồi mới cập nhật
  setTimeout(() => {
    form.elements.id.value = "";
    formTitle.textContent = "Thêm sách mới";
    submitBtn.textContent = "＋ Thêm vào tủ sách";
    ratingOutput.textContent = ratingInput.value;
    descCount.textContent = descInput.value.length;
    showErrors({});
  });
});

/* ---------- BƯỚC 27 + F7 · Thông báo toast tự ẩn (hỗ trợ Hoàn tác & lỗi) ---------- */
let toastTimer;
function hideToast() {
  clearTimeout(toastTimer);
  toastBox.hidden = true;
  toastBox.classList.remove("toast-error");
  toastUndoBtn.hidden = true;
}

function showToast(message, options = {}) {
  const { undoable = false, isError = false, duration = 2500 } = options;
  toastMessage.textContent = message;
  toastBox.classList.toggle("toast-error", isError);
  toastUndoBtn.hidden = !undoable;
  toastBox.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    hideToast();
  }, duration);
}

function toast(message, isError = false) {
  showToast(message, { isError, duration: isError ? 4200 : 2500 });
}

/* ---------- F8 · Xuất / Nhập books-export.json (schema chặt, ID duy nhất, màu an toàn) ---------- */
function validateImportedBooks(raw) {
  if (!Array.isArray(raw)) {
    throw new Error("File JSON phải chứa một mảng sách.");
  }

  const currentYear = new Date().getFullYear();
  const seenIds = new Set();
  const validated = [];

  raw.forEach((item, index) => {
    const label = `Mục #${index + 1}`;
    if (item === null || typeof item !== "object" || Array.isArray(item)) {
      throw new Error(`${label} không phải là đối tượng sách hợp lệ.`);
    }

    if (!Number.isInteger(item.id) || item.id <= 0) {
      throw new Error(`${label}: id phải là số nguyên dương.`);
    }
    if (seenIds.has(item.id)) {
      throw new Error(`${label}: trùng id (${item.id}).`);
    }
    seenIds.add(item.id);

    if (typeof item.title !== "string" || item.title.trim().length < 1) {
      throw new Error(`${label}: title phải là chuỗi không rỗng.`);
    }
    if (typeof item.author !== "string" || item.author.trim().length < 1) {
      throw new Error(`${label}: author phải là chuỗi không rỗng.`);
    }
    if (typeof item.category !== "string" || item.category.trim().length < 1) {
      throw new Error(`${label}: category phải là chuỗi không rỗng.`);
    }

    if (item.year !== null && item.year !== undefined) {
      if (!Number.isInteger(item.year) || item.year < 1000 || item.year > currentYear) {
        throw new Error(`${label}: year phải là số nguyên từ 1000 đến ${currentYear} hoặc null.`);
      }
    }

    if (!Number.isInteger(item.pages) || item.pages <= 0) {
      throw new Error(`${label}: pages phải là số nguyên dương.`);
    }
    if (!Number.isInteger(item.pagesRead) || item.pagesRead < 0 || item.pagesRead > item.pages) {
      throw new Error(`${label}: pagesRead phải là số nguyên từ 0 đến ${item.pages}.`);
    }

    if (!STATUS_ORDER.includes(item.status)) {
      throw new Error(`${label}: status chỉ chấp nhận want, reading hoặc done.`);
    }

    if (!Number.isInteger(item.rating) || item.rating < 0 || item.rating > 5) {
      throw new Error(`${label}: rating phải là số nguyên từ 0 đến 5.`);
    }

    if (typeof item.color !== "string" || !SAFE_HEX_COLOR.test(item.color.trim())) {
      throw new Error(`${label}: color phải là mã màu hex hợp lệ (#RGB hoặc #RRGGBB).`);
    }

    if (item.description !== undefined && item.description !== null && typeof item.description !== "string") {
      throw new Error(`${label}: description phải là chuỗi văn bản.`);
    }

    validated.push({
      id: item.id,
      title: item.title.trim(),
      author: item.author.trim(),
      category: item.category.trim(),
      year: item.year ?? null,
      pages: item.pages,
      pagesRead: item.status === "done" ? item.pages : item.pagesRead,
      status: item.status,
      rating: item.rating,
      color: item.color.trim(),
      description: (item.description ?? "").trim(),
    });
  });

  return validated;
}

exportBtn.addEventListener("click", () => {
  const payload = JSON.stringify(books, null, 2);
  const blob = new Blob([payload], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "books-export.json";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast(`Đã xuất ${books.length} cuốn sách ra books-export.json`);
});

importBtn.addEventListener("click", () => {
  importInput.click();
});

importInput.addEventListener("change", async (event) => {
  const file = event.target.files && event.target.files[0];
  if (!file) return;

  try {
    const text = await file.text();
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error("File không đúng định dạng JSON.");
    }

    const validated = validateImportedBooks(parsed);
    const ok = confirm(
      `Nhập ${validated.length} cuốn sách và thay thế toàn bộ ${books.length} cuốn hiện tại?`
    );
    if (!ok) return;

    clearUndo();
    clearSelection();
    books = validated;
    currentPage = 1;
    refresh();
    toast(`Đã nhập ${validated.length} cuốn sách từ JSON`);
  } catch (error) {
    toast(`Nhập JSON thất bại: ${error.message}`, true);
  } finally {
    importInput.value = "";
  }
});

/* ---------- BƯỚC 28 + 29 · Gọi Public API: Open Library ---------- */
const exploreForm = document.querySelector("#explore-form");
const exploreInput = document.querySelector("#explore-input");
const exploreState = document.querySelector("#explore-state");
const exploreList = document.querySelector("#explore-list");
let exploreResults = [];

exploreForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const keyword = exploreInput.value.trim();
  if (!keyword) return;

  const url = `https://openlibrary.org/search.json?q=${encodeURIComponent(keyword)}&limit=8&fields=key,title,author_name,first_publish_year,number_of_pages_median,cover_i`;
  exploreList.innerHTML = "";
  exploreState.hidden = false;
  exploreState.className = "state loading";
  exploreState.innerHTML = `<div class="spinner"></div><p>Đang gọi Open Library…</p>`;

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();           // { numFound, docs: [...] }

    exploreResults = (Array.isArray(json.docs) ? json.docs : []).map((doc) => ({
      title: String(doc.title ?? "Không rõ tên"),
      author: Array.isArray(doc.author_name) && doc.author_name[0] ? String(doc.author_name[0]) : "Không rõ",
      year: Number.isInteger(doc.first_publish_year) ? doc.first_publish_year : null,
      pages: Number.isInteger(doc.number_of_pages_median) && doc.number_of_pages_median > 0 ? doc.number_of_pages_median : 200,
      coverId: Number.isInteger(doc.cover_i) && doc.cover_i > 0 ? doc.cover_i : null,
    }));

    if (exploreResults.length === 0) {
      exploreState.className = "state";
      exploreState.innerHTML = `<p>Không tìm thấy sách nào cho “${escapeHTML(keyword)}”.</p>`;
      return;
    }
    exploreState.hidden = true;
    exploreList.innerHTML = exploreResults.map((item, index) => `
      <li>
        ${item.coverId
          ? `<img src="https://covers.openlibrary.org/b/id/${item.coverId}-S.jpg" alt="Bìa ${escapeHTML(item.title)}" loading="lazy">`
          : `<span class="no-cover">📖</span>`}
        <div class="info">
          <strong>${escapeHTML(item.title)}</strong>
          <span>${escapeHTML(item.author)} · ${item.year ?? "—"}</span>
        </div>
        <button class="btn btn-ghost btn-small" type="button" data-index="${index}">＋ Thêm</button>
      </li>`).join("");
  } catch (error) {
    exploreState.className = "state error";
    exploreState.innerHTML = `<p>⚠ Không gọi được API (${escapeHTML(error.message)}). Kiểm tra kết nối Internet rồi thử lại.</p>`;
  }
});

exploreList.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-index]");
  if (!button) return;
  const item = exploreResults[Number(button.dataset.index)];
  if (!item) return;

  books.push({
    id: generateUniqueId(),
    title: item.title,
    author: item.author,
    category: "Công nghệ",
    year: item.year,
    pages: item.pages,
    pagesRead: 0,
    status: "want",
    rating: 0,
    color: COVER_COLORS[books.length % COVER_COLORS.length],
    description: "Thêm từ Open Library.",
  });
  button.disabled = true;
  button.textContent = "✓ Đã thêm";
  refresh();
  toast(`Đã thêm “${item.title}” vào tủ sách`);
});

/* ---------- Khôi phục dữ liệu gốc ---------- */
document.querySelector("#reset-data").addEventListener("click", () => {
  if (!confirm("Xóa mọi thay đổi và tải lại dữ liệu gốc từ books.json?")) return;
  clearUndo();
  clearSelection();
  localStorage.removeItem(STORAGE_KEY);
  loadBooks();
});

/* ---------- BƯỚC 14 · Khởi động ứng dụng ---------- */
initTheme();
if (loadFromStorage()) {
  refresh();
} else {
  loadBooks();
}
