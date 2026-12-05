# ORION-9 — Visual Reference Guide

## 1. Единый художественный стиль

**Направление:** реалистичная по материалам, но вымышленная sci-fi промышленная экспедиция. Это не военная игра с земным оружием. Все устройства имеют авторские силуэты, световые камеры, энергетические кольца и читаемые игровые эффекты.

### Палитра

- Основной фон: `#0B101A`, `#0F172A`
- Графит: `#1E293B`
- Титан: `#94A3B8`, `#CBD5E1`
- Бирюзовый свет: `#06B6D4`, `#38BDF8`
- Индустриальный оранжевый: `#F59E0B`
- Редкая аномалия: фиолетовый акцент, умеренно и только для редких объектов.

### Материалы

Матовый графит, титановые панели, керамическая броня костюма, матовое стекло, прозрачные голубые энергетические камеры, небольшие оранжевые предупреждающие маркировки. Избегать дешёвого пластикового вида, чрезмерного свечения и одинаковых форм у всех предметов.

## 2. Основные визуальные референсы

В папке `references/` находится оригинальный SVG moodboard. Он задаёт палитру и общий характер. При создании финальных 3D-моделей сверяться с этим листом, но не копировать изображения из чужих игр.

### A. Персонаж от первого лица

**Силуэт:** промышленный костюм исследователя; тяжёлые перчатки, сегментированные запястья, сервисные индикаторы на предплечьях, аккуратные швы и панели. Руки не должны занимать слишком много экрана.

**Камера:** естественная высота человеческого роста, реалистичный FOV без сильного искажения, лёгкое движение при ходьбе, более выраженное движение при беге, без сильной тряски.

**Промт для концепта:**
> Original first-person sci-fi planetary explorer view, only the explorer's armored graphite and titanium gloves and forearms visible, cyan status lights, tiny orange industrial safety labels, alien mineral plain and distant ORION-9 research outpost, cinematic natural scale, grounded industrial science-fiction design, no text, no logos, no recognizable copyrighted character.

### B. Планета и база

> Original alien exoplanet environment for a first-person industrial exploration game, vast mineral plain, layered crater cliffs, unusual rock formations, a few crystalline deposits, distant compact research refinery with cyan navigation beacons, warm low sun, deep atmospheric scale, dark slate and titanium industrial architecture, cinematic but readable gameplay composition, no text.

### C. Пещера

> Original underground mineral cave for a sci-fi exploration game, large walkable human-scale chamber, visible rock pillars and layered ceiling, rare cyan and violet mineral deposits, small research lights and industrial survey markers, clear navigable floor, atmospheric volumetric lighting, no horror gore, no text.

## 3. Десять предметов коллекции — визуальные задания

Каждый предмет создаётся отдельно: боковой вид, вид сверху, вид от первого лица и иконка инвентаря. Сохранять единый язык материалов, но силуэты должны легко различаться.

1. **Импульсный пистолет**
   > Compact fictional energy sidearm, white titanium shell, graphite grip, one circular cyan energy chamber, simple readable silhouette, designed as a game prop, no real-world firearm resemblance, isolated studio background.

2. **Ионный карабин**
   > Fictional sci-fi ion carbine game prop, elongated industrial frame, twin cyan energy rails, layered titanium panels, orange service markings, clearly invented geometry, no real weapon details.

3. **Дуговой излучатель**
   > Fictional arc-energy projector, split crescent emitters around a floating cyan core, graphite and titanium housing, visible contained electric visual effect, original game prop.

4. **Криопроектор**
   > Fictional cryo projector tool, transparent frost-blue chamber, cooling fins, soft vapor effect, rounded industrial body, original game prop, no real-world weapon construction.

5. **Гравиманипулятор**
   > Fictional gravity manipulation device, two floating concentric rings, central dark crystal-like core, subtle spatial distortion, compact titanium handle, original science-fiction game equipment.

6. **Сонический резонатор**
   > Fictional sonic resonance emitter, layered circular membranes and concentric cyan wave rings, industrial graphite body, clean mechanical-art silhouette, original game tool.

7. **Фотонный лук**
   > Fictional futuristic photon bow, elegant angular composite arms, glowing cyan energy string, small orange locking accents, no arrows or realistic bow engineering, original energy game prop.

8. **Горнодобывающий луч**
   > Industrial handheld mineral extraction beam tool, large focusing ring, modular titanium nozzle, cyan core with ore-colored light, robust explorer equipment, designed for first-person gameplay.

9. **Фазовый эмиттер**
   > Fictional phase-energy emitter, two offset floating frames around a small luminous core, intermittent cyan outline effect, dark graphite and brushed titanium, highly distinctive silhouette.

10. **Новапроектор**
    > Fictional late-game nova energy projector, large contained luminous chamber, white titanium armor, graphite support frame, cyan core and restrained orange warning accents, visually powerful but clearly imaginary game device.

## 4. Правила 3D-реализации

- Вид от первого лица должен показывать правильную перспективу и масштаб рук.
- Модель удерживаемого предмета должна быть отдельной от мира, прикреплена к FPS-камере/рукам.
- Не использовать 2D-картинку вместо 3D-модели в игровом мире.
- Для каждой модели предусмотреть материалы, emissive-параметры, idle-анимацию, анимацию применения и корректный dispose.
- Силуэты предметов должны различаться даже при выключенном свечении.
- Не размещать слишком много ярких источников света одновременно: производительность важнее декоративного bloom.
- Не генерировать надписи внутри картинок; названия и UI-текст добавлять отдельно в интерфейсе.
