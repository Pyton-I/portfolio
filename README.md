# Portfolio

Сайт на Astro: https://pyton-i.github.io/portfolio/

- `src/data/projects/*.json` - по файлу на проект (название, обложка, порядок, блоки: `image`, `grid`, `text`, `video`, `model`, `links`).
- Оригиналы лежат вне репозитория, в `../portfolio-originals/<проект>/`. `npm run media` готовит из них WebP и MP4 (нужен ffmpeg).
- 3D-модель: положить `.glb` в `public/models/` и добавить блок `{ "type": "model", "src": "models/имя.glb" }`.
- `npm run dev` - просмотр, `npm run build && npm run check` - сборка и проверка.
