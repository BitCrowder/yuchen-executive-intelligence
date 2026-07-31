# Frontend

M1 前端目标：

- 提供经营智能驾驶舱的工作台骨架
- 接入后端报表扫描接口
- 展示报表目录、读取状态、月份识别、工作表命中和数据质量提示

## 启动

```bash
cd app/frontend
npm install
npm run dev
```

默认请求后端：

```text
http://127.0.0.1:8000/api
```

可通过 `.env` 覆盖：

```bash
VITE_API_BASE_URL=http://127.0.0.1:8000/api
```

