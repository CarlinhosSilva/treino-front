# Treino em Dia — Frontend

## Deploy gratuito no Cloudflare Pages

Importe o repositório `treino-front` no Cloudflare Pages com:

- Comando de build: `npm ci && npm run build`
- Diretório de saída: `dist`

Defina `VITE_API_BASE_URL` como a origem pública da API Render, sem `/api` ou barra final, por exemplo `https://treino-api.onrender.com`. O arquivo `public/_redirects` habilita o fallback das rotas da aplicação.

## Desenvolvimento local

```powershell
npm ci
npm run dev
```

Sem `VITE_API_BASE_URL`, as chamadas usam `/api` e o Vite as encaminha para `http://localhost:3000`.
