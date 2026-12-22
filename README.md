# KLAK 75 Pro: промо-страница

Отдельная промо-страница клавиатуры KLAK 75 Pro: 6 секций, одна 3D-сцена на всю страницу. Для компьютера и телефона: у вертикального экрана своя раскладка и свои ракурсы (`PHONE_POSE` в `src/story.js`, стили в конце `src/styles.css`).

Сайт: https://dark1367.github.io/klak-promo/

## Запуск

Нужен Node.js 22 или новее.

```bash
npm install
npm run dev
```

Адрес появится в терминале, обычно http://localhost:5173. Сборка: `npm run build`, просмотр сборки: `npm run preview`.

## Куда ведут кнопки

Адрес магазина лежит в одной строке: `SHOP_URL` в `src/config.js`. «Купить» ведёт на `/catalog/klak-75-pro`, «Собрать свою» на `/builder`.

## Как устроено

| Файл | Что внутри |
|---|---|
| `src/story.js` | вся анимация по скроллу: один таймлайн GSAP, время переходов в объекте `T`, кадры вступления в `DETAILS` |
| `src/main.js` | ScrollTrigger, печать, выбор свитча и набора, вступление |
| `src/scene/keyboard.js` | клавиши, слои, волны и свитч, который выходит к зрителю и раскрывается |
| `src/scene/stage.js` | камера, свет, стол |
| `src/scene/palettes.js` | цвета наборов и свет под них |
| `src/sound.js` | щелчки через Web Audio |
| `src/config.js` | характеристики из магазина и адрес магазина |
| `blender/build_model.py` | сборка модели из исходного `.blend` |
| `blender/pcb_texture.py` | рисунок платы |

## Скорость прокрутки

Константа `SCREENS` в `src/main.js`: сколько высот окна занимает единица времени истории. Меньше число, быстрее страница.

## Модель

`public/models/klak-promo.glb`, 1,3 МБ, сжатие Meshopt. Проверка имён и размера: `npm run check:model`.

- `Key_*`: 82 клавиши, имя совпадает с кодом клавиши в браузере (`Key_KeyK`, `Key_Enter`).
- `Switch_*`: свитч под каждой клавишей, все делят одну сетку.
- `Plate`, `PCB`, `Case`, `Battery`, `Knob`, `Cable`: слои и корпус.
- `SW_*`: подробный свитч для разреза: корпус, штоки трёх типов, муфта, пружина, контакты, пластина и плата с гнездом hot-swap.
- `Stem_*`: упрощённые штоки для остальных свитчей.

Пересобрать модель (нужен Python с пакетом `bpy`):

```bash
python blender/build_model.py KLAK_75_Pro.blend blender/klak-promo.glb
npm run model
```

## Публикация

После каждого push в `main` файл `.github/workflows/deploy.yml` собирает сайт и публикует его на GitHub Pages.

Шрифт Roboto Flex, лицензия OFL, текст лицензии в `src/fonts`.
