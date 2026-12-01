# Dữ liệu `MyoPS++` (`backend/myopspp/data/`)

## 1. Kiến trúc thư mục đang lưu

Dữ liệu lấy từ bản xuất chuẩn **`MyoPSpp_UNet2D_ROI128_1mm`** (gồm `35` ca `CenterB: Case2001..Case2035` và `45` ca `CenterC: Case3001..Case3045`, tổng `80` ca = `64 Train + 16 Test`), đặt mỗi bệnh nhân thành 1 thư mục cấp 1:

```text
backend/myopspp/data/
├── Case2001/
│   ├── Case2001_C0.nii.gz    (chuỗi bSSFP)
│   ├── Case2001_LGE.nii.gz   (chuỗi LGE)
│   ├── Case2001_T2.nii.gz    (chuỗi T2w)
│   └── Case2001_gd.nii.gz    (nhãn Ground Truth — tùy chọn)
├── Case2002/ ...
└── Case3045/ ...
```

*(Adapter `backend/myopspp/adapter.py` cũng hỗ trợ bố cục chia theo thư mục `bSSFP/LGE/T2w/label` và cache `.npy.h5`.)*

---

## 2. Thành phần & Đặc tính dữ liệu

- **Đơn vị lưu trữ**: Mỗi file `.nii.gz` là **1 khối 3D của 1 bệnh nhân** cho **1 chuỗi MRI**, kích thước chuẩn hóa **`(128, 128, D)`** (đã qua bước tiền xử lý ngoài repo: resample mặt phẳng XY về `1.0 × 1.0 mm` và cắt ROI `128×128 mm` quanh tâm tim bằng U-Net 2D Localizer).
- **Miền giá trị pixel (Intensity)**:
  - Các ảnh `_C0`, `_LGE`, `_T2` trong bản `ROI128_1mm` **đã được chuẩn hóa sẵn về `[0.0, 1.0]`** theo phân vị `[p1, p99]` trên voxel dương của SCAR (**không dùng chia `255`**).
- **Thông số không gian (`spacing` / `affine`)**:
  - Giữ nguyên **kích thước vật lý thật theo `mm`** trong header NIfTI (ví dụ `(1.0, 1.0, 10.0) mm`).
  - Dùng trực tiếp để tính **HD95 theo `mm`** (`myopspp_predicted_roi_mm_v1`), ước tính thể tích mô theo **`mL`**, và dựng chồng lát 3D đúng tỉ lệ vật lý thật.
- **Lưu ý tập Train / Test**: Trong `80` ca hiện lưu gồm `64 Train + 16 Test` theo split chuẩn của SCAR (`dataset_manifest.json`); khi đánh giá khách quan cần đối chiếu đúng trên **16 ca Test**.

---

## 3. Xử lý & Ánh xạ nhãn trong `backend/myopspp/adapter.py`

- **Chuẩn hóa ảnh (`normalize_myopspp_image`)**:
  - Nếu ảnh đã nằm trong `[0, 1.001]` (bản `ROI128_1mm` đang lưu) → **giữ nguyên**, tuyệt đối không chuẩn hóa lại và không chia `255`.
  - Nếu đưa ảnh MRI thô có `max > 1.001` → tự động chuẩn hóa phân vị `[p1, p99]` trên các voxel dương.
- **Ánh xạ nhãn (`canonicalize_myopspp_label`) — KHÔNG BAO GIỜ ĐẢO `2 ↔ 3`**:
  - Nhãn `_gd.nii.gz` trong bản `ROI128_1mm` vẫn lưu **mã nhãn y tế gốc**: `{0, 200, 500, 600, 1220, 2221}`.
  - Adapter tự động kiểm tra tập giá trị duy nhất và xử lý 2 trường hợp:
    1. Nếu nhãn thuộc mã gốc `{0, 200, 500, 600, 1220, 2221}` → **ánh xạ sang canonical `{0, 1, 2, 3}`** theo đúng chuẩn SCAR:
       - `0, 500 (LV), 600 (RV)` → `0` (Background)
       - `200` → `1` (Normal Myocardium)
       - `1220` → `2` (Edema)
       - `2221` → `3` (Scar)
    2. Nếu nhãn đã là `{0, 1, 2, 3}` (file cache `.npy.h5` đã canonical) → **giữ nguyên 100% (identity mapping)**, không đảo `2 ↔ 3`.
