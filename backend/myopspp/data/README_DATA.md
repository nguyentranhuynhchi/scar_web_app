# MyoPS++ Data Folder

Copy các ca bệnh MyoPS++ (ưu tiên bản ROI `MyoPSpp_UNet2D_ROI128_1mm` hoặc NIfTI/H5) vào thư mục này theo **một trong 3 bố cục**:

### Bố cục 1 — NIfTI theo thư mục chuỗi (Khuyên dùng)
```
data/
├── bSSFP/   Case1001.nii.gz
├── LGE/     Case1001.nii.gz
├── T2w/     Case1001.nii.gz
└── label/   Case1001.nii.gz   (tùy chọn — hỗ trợ cả mã thô 0/200/500/600/1220/2221 lẫn 0..3 canonical)
```

### Bố cục 2 — Cache `.npy.h5` từ pipeline SCAR / mmFormer
```
data/
├── bSSFP/test_vol_h5/   Case1001.npy.h5
├── LGE/test_vol_h5/     Case1001.npy.h5
└── T2w/test_vol_h5/     Case1001.npy.h5
```

### Bố cục 3 — Mỗi bệnh nhân 1 folder riêng
```
data/
└── Case1001/
    ├── Case1001_C0.nii.gz     (hoặc _bSSFP)
    ├── Case1001_DE.nii.gz     (hoặc _LGE)
    ├── Case1001_T2.nii.gz     (hoặc _T2w)
    └── Case1001_gd.nii.gz     (hoặc _label, tùy chọn)
```

> Adapter MyoPS++ giữ nguyên intensity `[0,1]` nếu là bản ROI export (không re-normalize), tự chạy percentile `[p1, p99]` nếu là MRI thô, ánh xạ `200→1, 1220→2, 2221→3, 0/500/600→0` (và giữ nguyên không swap nếu đã là `0..3`), và đọc `spacing` vật lý thật theo `mm` cho cả HD95 lẫn mô hình Tim 3D.
