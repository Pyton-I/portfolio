# Portfolio

Сайт на Astro: https://pyton-i.github.io/portfolio/

- `src/data/projects/*.json` - по файлу на проект (название, обложка, порядок, блоки: `image`, `grid`, `text`, `video`, `model`, `links`).
  Проект в двух разделах сразу: `"alsoIn": { "section": "3d", "order": 1 }` (как в `udo-clay.json`), страница при этом одна.
- Оригиналы лежат вне репозитория, в `../portfolio-originals/<проект>/`. `npm run media` готовит из них WebP и MP4 (нужен ffmpeg).
- 3D-модель: положить `.glb` в `public/models/` и добавить блок `{ "type": "model", "src": "models/имя.glb" }`.
- 3D-модель с шейдером Cel Shade (как в проекте Cowboy): тот же блок с `"shader": "cel"` и `"poster": "models/имя.webp"`. Файл `.glb` для неё готовится отдельно: в Blender запекается Ambient Occlusion, свет считается в браузере и поворачивается за камерой. Необязательные поля: `"ratio"` (ширина / высота) и `"background"` (CSS-фон).
- `npm run dev` - просмотр, `npm run build && npm run check` - сборка и проверка.
