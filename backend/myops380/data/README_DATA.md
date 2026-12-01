# MyoPS380 Data Folder

Copy các ca bệnh MyoPS380 của bạn vào thư mục này theo **một trong 3 bố cục** sau (Adapter tự nhận diện):

### Bố cục 1 — NIfTI thô theo thư mục chuỗi (Khuyên dùng)
```
data/
├── bSSFP/   case0001.nii.gz
├── LGE/     case0001.nii.gz
├── T2w/     case0001.nii.gz
└── label/   case0001.nii.gz   (tùy chọn — nếu có sẽ tính đủ 4 metric SCAR)
```

### Bố cục 2 — Cache `.npy.h5` từ pipeline SCAR / mmFormer
```
data/
├── bSSFP/test_vol_h5/   case0001.npy.h5
├── LGE/test_vol_h5/     case0001.npy.h5
└── T2w/test_vol_h5/     case0001.npy.h5
```

### Bố cục 3 — Mỗi bệnh nhân 1 folder riêng
```
data/
└── case0001/
    ├── case0001_bSSFP.nii.gz
    ├── case0001_LGE.nii.gz
    ├── case0001_T2w.nii.gz
    └── case0001_label.nii.gz   (tùy chọn)
```

> Adapter MyoPS380 tự chuẩn hóa `unit255` (`clip(img/255, 0, 1)` nếu ảnh ở thang `[0,255]`), hoán đổi nhãn legacy `2 <-> 3` sang chuẩn canonical (`0=BG, 1=Myo, 2=Edema, 3=Scar`), và chấm HD95 theo đơn vị `voxel`.
