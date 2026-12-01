# SCAR CMR — Clinical Cardiac MRI Pathology Segmentation Workstation

Ứng dụng **Web + Desktop App (PWA / Standalone)** hỗ trợ phân đoạn bệnh lý cơ tim trên ảnh MRI tim đa chuỗi (**bSSFP**, **LGE**, **T2w**) theo cấp bệnh nhân (3D volume), tích hợp kiểm định trực quan 2D/3D, đánh giá chuẩn **SCAR** và lưu lịch sử thực nghiệm bằng SQLite.

---

## 1. Tổng quan chức năng

- **Phân đoạn 4 lớp chuẩn canonical**: `0: Background`, `1: Normal Myocardium`, `2: Edema`, `3: Scar`.
- **Cô lập hoàn toàn 2 bộ dữ liệu**: `MyoPS380` (`voxel`) và `MyoPS++` (`mm`) có thư mục dữ liệu, adapter tiền xử lý, kiến trúc model và checkpoint tách riêng.
- **Trực quan hóa lâm sàng**:
  - Lưới đa lát 2D (`bSSFP | LGE | T2w` → `Dự đoán AI | Ground Truth`), zoom `1×–6×` kèm vách kéo so sánh AI/GT.
  - Khung xếp chồng lát 3D (`Three.js`) để trống trung thực khoảng hở giữa các lát cắt (không nội suy giả).
  - Lịch sử đánh giá tự động lưu trong `backend/storage/history.db`, bấm lại bất kỳ lượt nào để nạp toàn bộ kết quả 2D/3D.
- **Chạy Web hoặc Desktop App trên cùng một mã nguồn**: mở trình duyệt, cài PWA (`Cài App`), hoặc chạy trực tiếp cửa sổ ứng dụng độc lập (`start_app.bat`).

---

## 2. Kiến trúc thư mục

```text
scar_web_app/
├── launch.py                                   # Launcher chọn Web / Desktop App / Dev Mode
├── start_web.bat                               # Chạy nhanh chế độ Web
├── start_app.bat                               # Chạy nhanh chế độ Desktop App độc lập
├── backend/                                    # FastAPI + PyTorch + SQLite
│   ├── main.py                                 # API server + phục vụ frontend/dist
│   ├── requirements.txt
│   ├── core/                                   # Dùng chung: metrics SCAR 3D, renderer 2D/3D, registry, history_db
│   ├── routers/                                # REST API: catalog, patients, predict, history
│   ├── storage/                                # Runtime: history.db + cache kết quả JSON
│   ├── myops380/                               # Nhánh độc lập MyoPS380
│   │   ├── adapter.py                          # Chuẩn hóa unit255 + đảo nhãn legacy 2 <-> 3
│   │   ├── data/                               # <-- Đặt dữ liệu MyoPS380 vào đây (xem README_DATA.md)
│   │   └── models/
│   │       ├── mmformer/{arch/, runner.py, checkpoints/}
│   │       └── samed/{arch/, runner.py, checkpoints/}
│   └── myopspp/                                # Nhánh độc lập MyoPS++
│       ├── adapter.py                          # Giữ [0,1] / percentile + ánh xạ 200/1220/2221 + spacing mm
│       ├── data/                               # <-- Đặt dữ liệu MyoPS++ vào đây (xem README_DATA.md)
│       └── models/
│           ├── mmformer/{arch/, runner.py, checkpoints/}
│           └── samed/{arch/, runner.py, checkpoints/}
└── frontend/                                   # React + TypeScript + Vite + Tailwind + Three.js + PWA
```

---

## 3. Dữ liệu đầu vào, xử lý trong repo & quy tắc ánh xạ nhãn

| Bộ dữ liệu | Thư mục lưu | Định dạng đầu vào hỗ trợ | Tiền xử lý trong repo (`adapter.py`) | Ánh xạ nhãn Ground Truth | Đơn vị đánh giá |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **`MyoPS380`** | `backend/myops380/data/` | NIfTI 3D `.nii/.nii.gz` (`bSSFP/`, `LGE/`, `T2w/`, `label/`), cache `.npy.h5`, hoặc Upload trên UI | Tự nhận thang `[0, 255]` → chia `255` (`unit255`); nếu đã `[0, 1]` thì giữ nguyên | **Có đảo `2 ↔ 3`** từ legacy (`2=Scar, 3=Edema`) sang canonical (`2=Edema, 3=Scar`) | `voxel` |
| **`MyoPS++`** | `backend/myopspp/data/` | NIfTI bản đã cắt ROI `128×128 (1mm)` (`CaseXXXX/_C0,_LGE,_T2,_gd`), cache `.npy.h5`, hoặc Upload | Giữ nguyên `[0, 1]` của bản ROI export (không `/255`); nếu ảnh thô `> 1.0` → percentile `[p1, p99]` | **Không đảo `2 ↔ 3`**; tự ánh xạ mã gốc `{0,200,500,600,1220,2221} → {0,1,2,3}` (giữ nguyên nếu đã `0..3`) | `mm` (đọc `spacing` thật từ header) |

> **Lưu ý phạm vi `MyoPS++`**: Repo chưa nhúng bước U-Net 2D Localizer tự cắt ROI từ ảnh thô toàn lồng ngực; dữ liệu `MyoPS++` đưa vào cần ở dạng đã cắt ROI `128×128 (1mm)` (`MyoPSpp_UNet2D_ROI128_1mm`). Chi tiết bố cục file xem trong [`backend/myops380/data/README_DATA.md`](backend/myops380/data/README_DATA.md) và [`backend/myopspp/data/README_DATA.md`](backend/myopspp/data/README_DATA.md).

---

## 4. Mô hình tích hợp & Đánh giá (SCAR 3D Protocol)

- **Mô hình hiện có** (kiến trúc nằm trong `arch/`, logic suy luận trong `runner.py` ở từng thư mục bộ dữ liệu):
  - **`mmFormer`**: 3 nhánh CNN + Intra/Inter-Modal Transformer, đầu vào `3 × 128 × 128` (`~24.05M` params).
  - **`SAMed`**: SAM ViT-B + LoRA (`rank=4`) + Mask Decoder, đầu vào `3 × 128 × 128` (`~90.73M` params).
- **Cách đánh giá** ([`backend/core/metrics.py`](backend/core/metrics.py)):
  - Suy luận toàn bộ `N` lát cắt của 1 bệnh nhân, ghép lại thành khối 3D `(H, W, D)` (không TTA, không hậu xử lý LCC).
  - Tính **3D Dice (%)** và **3D HD95** cho 4 chỉ số chuẩn SCAR:
    1. **Scar**: lớp `[3]`
    2. **Edema Inclusive**: lớp `[2 ∪ 3]`
    3. **Myocardium (MyoRing)**: lớp `[1 ∪ 2 ∪ 3]`
    4. **Avg. Pathology**: trung bình cộng của `Scar` và `Edema Inclusive`
  - Tự chuyển đơn vị HD95 theo bộ dữ liệu: `voxel` cho `MyoPS380` (`spacing=None`), `mm` cho `MyoPS++` (dùng `spacing` vật lý từ header NIfTI/H5).

---

## 5. Hướng dẫn cài đặt & chạy nhanh cho người mới clone repo

*(Lưu ý: dữ liệu ảnh y tế và file checkpoint `.pt` không được commit lên Git do dung lượng lớn — cần tải và đặt vào đúng thư mục bên dưới.)*

### Bước 1 — Cài môi trường (Python `>= 3.10`, Node.js `>= 20`)
```bash
# Backend
pip install -r backend/requirements.txt

# Frontend (build sẵn 1 lần)
cd frontend
npm install
npm run build
cd ..
```

### Bước 2 — Đặt dữ liệu vào đúng thư mục
- **MyoPS380** → đặt 4 thư mục NIfTI vào `backend/myops380/data/`:
  ```text
  backend/myops380/data/
  ├── bSSFP/   case0001.nii.gz ...
  ├── LGE/     case0001.nii.gz ...
  ├── T2w/     case0001.nii.gz ...
  └── label/   case0001_gt.nii.gz ...   (tùy chọn)
  ```
- **MyoPS++** → đặt các thư mục từng ca bệnh (`MyoPSpp_UNet2D_ROI128_1mm/cases/CenterB & CenterC`) trực tiếp vào `backend/myopspp/data/`:
  ```text
  backend/myopspp/data/
  ├── Case2001/
  │   ├── Case2001_C0.nii.gz
  │   ├── Case2001_LGE.nii.gz
  │   ├── Case2001_T2.nii.gz
  │   └── Case2001_gd.nii.gz            (tùy chọn)
  └── Case3001/ ...
  ```

### Bước 3 — Đặt file checkpoint `.pt` vào đúng thư mục model tương ứng
```text
backend/myops380/models/mmformer/checkpoints/<file>.pt
backend/myops380/models/samed/checkpoints/<file>.pt
backend/myopspp/models/mmformer/checkpoints/<file>.pt
backend/myopspp/models/samed/checkpoints/<file>.pt
```

### Bước 4 — Bấm chạy
- **Windows (1 click)**:
  - Nhấp đúp **`start_web.bat`** → mở trình duyệt tại `http://127.0.0.1:8000` (có nút **Cài App** trên Header để cài PWA).
  - Nhấp đúp **`start_app.bat`** → mở thẳng cửa sổ **Desktop App** độc lập.
- **Dòng lệnh**:
  ```bash
  python launch.py --mode web   # Chế độ Web
  python launch.py --mode app   # Chế độ Desktop App
  python launch.py --mode dev   # Chế độ phát triển (FastAPI :8000 + Vite HMR :5173)
  ```
