# 节假日网站

中国节假日、黄历、星座、薪酬计算 — 自部署版。

- spec: `docs/superpowers/specs/2026-08-10-china-holiday-site-design.md`
- plan: `docs/superpowers/plans/2026-08-10-china-holiday-site.md`

## 开发

```bash
pnpm install
pnpm -r build
pnpm -r test
```

## 部署

```bash
docker compose -f infra/docker/docker-compose.yml up -d
```