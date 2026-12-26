# Portfolio

Сайт на Astro: https://pyton-i.github.io/portfolio/

- `src/data/projects/*.json` - по файлу на проект (название, обложка, порядок, блоки: `image`, `grid`, `text`, `video`, `model`, `links`).
  Проект в двух разделах сразу: `"alsoIn": { "section": "3d", "order": 1 }` (как в `udo-clay.json`), страница при этом одна.
- Оригиналы лежат в `portfolio-originals/<проект>/`: только на этом компьютере, в git не попадают (`.gitignore`). `npm run media` готовит из них WebP и MP4 (нужен ffmpeg).
- 3D-модель: положить `.glb` в `public/models/` и добавить блок `{ "type": "model", "src": "models/имя.glb" }`.
- 3D-модель с шейдером Cel Shade (как в проекте Cowboy): тот же блок с `"shader": "cel"` и `"poster": "models/имя.webp"`. Файл `.glb` для неё готовится отдельно: в Blender запекается Ambient Occlusion, свет считается в браузере и поворачивается за камерой. Необязательные поля: `"ratio"` (ширина / высота) и `"background"` (CSS-фон).
- **Редактор:** `edit.cmd` (двойной щелчок) или `npm run edit`. Открывает сайт с панелью правки на этом компьютере: тексты и их оформление, картинки, видео, отступы, новые проекты. Пишет в `src/data` и `public`, на сайт правки попадают по кнопке «Опубликовать»: она собирает и проверяет сайт, затем коммитит и пушит в `main` только данные и медиа (`editor/publish.mjs`).
- `src/data/theme.json` - общее оформление и загруженные шрифты, `src/data/site.json` - имя, меню и другие постоянные надписи, `styles` в проекте или блоке - оформление одного места.
- `npm run dev` - просмотр, `npm run build && npm run check` - сборка и проверка.
