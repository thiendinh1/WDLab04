# WDLab04 – JavaScript, DOM, Events & API

Hai ứng dụng độc lập, viết bằng HTML, CSS và JavaScript thuần. Không cần cài gói npm.

## Chạy cục bộ

Tại thư mục chứa README, chạy `python3 -m http.server 5500 --bind 127.0.0.1`, sau đó mở:

- [ReadNest Extended](http://localhost:5500/ReadNest-extended/) — quản lý tủ sách, cập nhật tiến độ, tìm kiếm sau 300 ms, lọc theo năm và sao, phân trang 8 cuốn, biểu đồ thể loại, thao tác hàng loạt, hoàn tác xóa trong 5 giây, xuất/nhập JSON, giao diện sáng/tối. Nhấn `/` để tìm và `Esc` để xóa từ khóa.
- [RecipeBox](http://localhost:5500/RecipeBox/) — 16 món với hình SVG cục bộ, tìm theo tên hoặc nguyên liệu, kết hợp loại món, độ khó và yêu thích. Nhập mỗi nguyên liệu trên một dòng. Khi thêm món từ TheMealDB, kiểm tra lại thời gian và khẩu phần trước khi lưu.

Có thể dùng Live Server thay cho Python. Không mở bằng `file://` vì hai ứng dụng dùng `fetch` để đọc JSON. Cần Internet cho Open Library và TheMealDB.

## Kiểm tra

1. Mở DevTools → Network trong phiên mới, tải trang và kiểm tra `books.json` hoặc `recipes.json` trả mã 200.
2. Thêm, sửa một mục rồi tải lại trang. Kiểm tra Application → Local Storage (`readnest.books`, `recipebox.recipes.v1`). Dữ liệu chỉ tồn tại trên trình duyệt và origin hiện tại.
3. Thử tìm `clean code` trên Open Library hoặc `chicken` trên TheMealDB. Kiểm tra chế độ di động ở 390 px.
4. Chỉ dùng khôi phục dữ liệu gốc khi không cần giữ thay đổi. ReadNest hỗ trợ xuất tủ sách trước khi khôi phục.
