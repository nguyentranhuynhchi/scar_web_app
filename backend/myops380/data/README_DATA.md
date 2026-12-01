# Dữ liệu `MyoPS380` (`backend/myops380/data/`)

## 1. Kiến trúc thư mục đang lưu

```text
backend/myops380/data/
├── bSSFP/   case0001.nii.gz ... case0380.nii.gz
├── LGE/     case0001.nii.gz ... case0380.nii.gz
├── T2w/     case0001.nii.gz ... case0380.nii.gz
└── label/   case0001_gt.nii.gz ... case0380_gt.nii.gz   (tùy chọn; thiếu vẫn chạy suy luận)
```

*(Adapter `backend/myops380/adapter.py` cũng hỗ trợ thêm cache 3D `Processed_data/{bSSFP,LGE,T2w}/test_vol_h5/*.npy.h5` và thư mục từng bệnh nhân `data/<case_id>/`.)*

---

## 2. Thành phần & Đặc tính dữ liệu

- **Đơn vị lưu trữ**: Mỗi file `.nii.gz` là **1 khối 3D của 1 bệnh nhân** cho **1 chuỗi MRI**, kích thước `(128, 128, D)` (thường `D = 3–8` lát cắt trục ngắn đã crop sẵn quanh tim và đăng ký ảnh sơ bộ từ bộ dữ liệu gốc).
- **Miền giá trị pixel (Intensity)**:
  - Bản NIfTI thô đang lưu: thang **`[0, 255]`** (`float32`).
  - Bản cache `.npy.h5` (nếu dùng): đã chuẩn hóa **`[0.0, 1.0]`**.
- **Thông số không gian (`spacing` / `affine`)**:
  - Header NIfTI gốc của bộ MyoPS380 công khai đã bị đưa về ma trận đơn vị `zooms = (1.0, 1.0, 1.0)`, `units = unknown` (không lưu `mm` vật lý thật).
  - Do đó đánh giá HD95 dùng đơn vị **`voxel`** (`spacing = None` theo chuẩn SCAR `myops380_voxel_v3`), còn khung 3D chỉ hiển thị chồng lát tương đối (gán mặc định `Δz = 8.0 vx`).
- **Phân chia tập Train / Test**:
  - Toàn bộ cohort gồm **380 ca** (`304 Train + 76 Test`).
  - **76 ca Test chuẩn** (`test_vol.txt`) là các mã chia 5 dư 1: `case0001`, `case0006`, `case0011`, ..., `case0376`. Khi báo cáo/đánh giá khách quan, **chỉ chấm trên 76 ca Test này** để tránh data leakage từ 304 ca Train.

---

## 3. Xử lý & Ánh xạ nhãn trong `backend/myops380/adapter.py`

- **Chuẩn hóa ảnh (`normalize_myops380_image`)**:
  - Nếu `max ∈ (1.001, 255.01]` → tự động áp dụng **`unit255`** (`clip(img / 255.0, 0, 1)`).
  - Nếu đã nằm trong `[0, 1.001]` → **giữ nguyên**, không chia lại.
- **Ánh xạ nhãn (`canonicalize_myops380_label`) — BẮT BUỘC ĐỔI**:
  - Nhãn gốc MyoPS380 dùng thứ tự **legacy**: `0 = Background`, `1 = Normal Myo`, **`2 = Scar`**, **`3 = Edema`**.
  - Adapter **tự động đảo `2 ↔ 3`** qua bảng `LUT = [0, 1, 3, 2]` để chuyển về chuẩn **canonical**:
    - `0`: Background
    - `1`: Normal Myocardium
    - `2`: Edema (exclusive)
    - `3`: Scar
  - *(Chỉ giữ nguyên không đảo nếu file `.h5` có sẵn thuộc tính `attrs["label_order"] == "canonical"`.)*
