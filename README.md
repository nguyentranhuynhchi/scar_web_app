# SCAR Clinical CMR Segmentation Workstation

Hệ thống Web + Desktop App chuyên dụng cho bài toán phân đoạn bệnh lý cơ tim trên MRI tim đa chuỗi (**bSSFP**, **LGE**, **T2w**) theo chuẩn đánh giá **SCAR** trên hai bộ dữ liệu độc lập **MyoPS380** (`voxel`) và **MyoPS++** (`mm`).

---

## 1. Kiến trúc thư mục tách biệt hoàn toàn theo Backend/Frontend và Dataset

```text
scar_web_app/
├── launch.py                             # Launcher 1 lựa chọn: Web Mode / Desktop App Mode / Dev Mode
├── start_web.bat                         # Double-click mở chế độ Web
├── start_app.bat                         # Double-click mở chế độ Desktop App độc lập
├── backend/                              # FastAPI + PyTorch + SQLite
│   ├── main.py                           # FastAPI entrypoint + phục vụ SPA khi chạy chế độ App/Prod
│   ├── core/                             # Dùng chung: SCAR 3D metrics, renderer 2D/3D, registry, SQLite history
│   ├── routers/                          # REST API: catalog, patients, predict, history
│   ├── myops380/                         # Độc lập hoàn toàn cho MyoPS380
│   │   ├── adapter.py                    # Chuẩn hóa unit255 + đảo nhãn legacy 2<->3 sang canonical 0..3
│   │   ├── data/                         # <-- COPY DỮ LIỆU MYOPS380 VÀO ĐÂY
│   │   └── models/
│   │       ├── mmformer/{arch/, runner.py, checkpoints/}   # <-- COPY .pt mmFormer MyoPS380 VÀO checkpoints/
│   │       └── samed/{arch/, runner.py, checkpoints/}      # <-- COPY .pt SAMed MyoPS380 VÀO checkpoints/
│   └── myopspp/                          # Độc lập hoàn toàn cho MyoPS++
│       ├── adapter.py                    # Giữ nguyên ROI [0,1] / percentile thô + map 200/1220/2221 + spacing mm
│       ├── data/                         # <-- COPY DỮ LIỆU MYOPS++ VÀO ĐÂY
│       └── models/
│           ├── mmformer/{arch/, runner.py, checkpoints/}   # <-- COPY .pt mmFormer MyoPS++ VÀO checkpoints/
│           └── samed/{arch/, runner.py, checkpoints/}      # <-- COPY .pt SAMed MyoPS++ VÀO checkpoints/
└── frontend/                             # React + TypeScript + Vite + Tailwind + Three.js + PWA
```

---

## 2. Chỗ copy Data & Checkpoint của bạn

1. **Dữ liệu bệnh nhân** (hỗ trợ cả NIfTI `bSSFP/LGE/T2w/label`, cache `.npy.h5` từ SCAR/mmFormer, thư mục từng bệnh nhân, hoặc Upload trực tiếp trên giao diện):
   - MyoPS380 → `backend/myops380/data/`
   - MyoPS++  → `backend/myopspp/data/`
2. **Checkpoint `.pt` / `.pth`**:
   - MyoPS380 mmFormer → `backend/myops380/models/mmformer/checkpoints/`
   - MyoPS380 SAMed    → `backend/myops380/models/samed/checkpoints/`
   - MyoPS++ mmFormer  → `backend/myopspp/models/mmformer/checkpoints/`
   - MyoPS++ SAMed     → `backend/myopspp/models/samed/checkpoints/`

> Sau khi copy thêm file, bấm nút **Refresh** (biểu tượng xoay) trên góc phải TopBar — hệ thống tự nhận ngay không cần khởi động lại.

---

## 3. Khởi chạy (Web hoặc Desktop App chỉ với 1 lựa chọn)

- **Cách nhanh nhất**:
  - Chạy `start_web.bat` (hoặc `python launch.py --mode web`) → mở **Web** (có sẵn nút **Install App (PWA)** trên TopBar để cài thành App Desktop/Mobile).
  - Chạy `start_app.bat` (hoặc `python launch.py --mode app`) → mở **Desktop App** cửa sổ phần mềm độc lập (dùng `pywebview` nếu đã cài, hoặc tự động dùng cửa sổ `--app` không viền trình duyệt của Edge/Chrome).
  - Chạy `python launch.py` (không tham số) → hiện menu chọn `[1] Web`, `[2] Desktop App`, `[3] Dev Mode`.
- **Chế độ lập trình tách biệt Front/Back (Hot Reload)**:
  ```powershell
  python launch.py --mode dev
  ```
  Backend chạy tại `http://127.0.0.1:8000`, Frontend Vite chạy tại `http://127.0.0.1:5173`.
