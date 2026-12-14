# Flow Widgets

## School Flow 18.0.0

- Добавлены темы, настройка цветов классов, режим «Фокус» и персональные даты. По умолчанию сохраняется оформление по погоде.
- В обзоре видны прогресс дня и недели, общие перемены и разница во времени окончания занятий. Калькулятор учитывает только загруженные числовые оценки с одинаковым весом.
- В дневнике можно отметить домашнее задание, отменить отметку и увидеть изменения относительно обычного расписания. Учитываются доступные локальные замены.
- Для свежей оценки пути до остановки подсвечивается подходящий рейс с минутой на посадку.
- Встроенная ручная проверка School Flow использует один коммит GitHub для кода и описания выпуска. Версия и SHA-256 проверяются до установки. Поддерживается возврат к предыдущей локальной копии.

- Life Flow 2.2.0: Smart Activity + Flow Update Center.
- School Flow 16.4.0: Smart GPS + Flow Update Center.
- Private profile and settings remain on device. PC Bridge v2 unchanged.

- Life Flow 2.3.0: manual mode switch; local manually entered EUR balance (hidden by default); local meal photo diary. No live bank integration or automated calorie estimation.

- Life Flow 2.3.1: optional read-only cloud Mock ASPSP test balance; explicitly labeled Sandbox, separate local token, cached offline state. Real Luminor remains manual.

- Life Flow 3.0.0: dashboard and card builder, local love photo and plans, tasks, manual savings goal, focus notifications, estimated school departure, rule-based assistant, PC media, daily recap, themes and quick actions. Existing Sandbox and PC read-only integration unchanged. No external AI, direct HealthKit, cloud sync, or remote power control.

- Life Flow 3.0.1: mode-aware GPS and schedule loading; per-run schedule and tram parsing cache; one-pass next tram selection; bounded weather artwork cache; lazy dashboard calculations and PC fetch only for visible cards; adaptive refresh requests for manually selected modes. Existing settings and features retained.

- Life Flow 3.0.2: native manual refresh action beside mode switch; force data refresh for the current mode, compact small-widget header; legacy medium/large URL fallback opens a fresh preview. No settings changes.

- Life Flow 3.0.3: custom fixed-size header actions; separated weather and controls; updated-time and warning indicator; refined glass cards; small/medium/large dashboard previews and local diagnostics; bounded tram fallback; Smart Morning finds next school day; removed duplicate refresh scheduling in Life renderer. Device verification still required.

- Life Flow 3.1.0: per-mode palettes, twelve named presets, seasonal selection, custom HEX palette with contrast correction, local photo wallpaper with scrim, cached weather-inspired artwork, configurable glass and glow, activity rings, and bounded local CPU/RAM samples. No remote storage of photos or metrics. Existing settings and actions retained. Device rendering requires verification.

- Life Flow 3.2.0: unified weather/time-aware color renderer using existing sunrise/sunset data; weather objects, mode silhouettes, bounded cache keyed by phase and mode; removed unreachable School Flow renderer and duplicate GPS/sky implementations; merged standalone Music into Home (dashboard card retained) and Recap into Tasks; legacy mode/card migration, removed redundant Quick Actions menu. Personal files and bank/PC settings retained. Static snapshots, not animated. Device verification required.

- Life Flow 3.2.1: time-indexed weather snapshots (cloud drift, celestial movement, twinkling, precipitation, fog and waves); bounded per-size cache includes motion phase; local CSS-animated weather preview with reduced-motion support; motion toggle and existing refresh cadence unchanged. iOS home widgets are still snapshots, not continuous animation.

- Life Flow 4.0.0: Atmosphere visual overhaul. Rich layered weather scenes, illuminated silhouettes, colored glass panels, data-state chips, battery/task rings, weather ribbon on large classic layouts, cinema/minimal scene and comfort/compact density settings. Existing widget modes, local settings, update flow and integration logic retained. iOS home widgets remain snapshots. Tested with mocked rendering, not real iPhone.

- Life Flow 4.0.1: fix opaque backgroundGradient covering backgroundImage; use exactly one background, including cache hits and photo mode. Draw even if cache is inaccessible. Increase rain/snow visibility and glass transparency. Add background source to diagnostics and flag rendering fallback. Regression tests model gradient-over-image compositing; on-device confirmation still needed.

- Life Flow 5.0.1: promote the rebuilt 5.x interface to main after regression fixes. Preserve stable mode key with beta fallback, both trams/classes in small layout, show GPS and both class summaries on medium transport, use snapshot countdowns to avoid count-up after expiry, isolate Weather Lab from real wallpaper/cache, restore local food/love photos and test-balance stale timestamp, handle malformed weather/PC data. Existing records and sandbox-only bank integration preserved. Physical iPhone testing still required.

- Life Flow 5.1.0: Today card and mode with optional local task deadlines, upcoming lessons, and school-bound departure estimates with forecast, cache, or timetable labels. More visible rain and snow on native widget scenes and photo wallpaper. Diagnostics record the last widget render, weather data and fallback reasons. Validated with mocked Scriptable; physical iPhone test pending.

- Life Flow 5.2.0: Bloom visual release. Saturated mode palettes, Blossom and Prism themes, layered aurora and heart scenes, color-accented glass cards, larger relationship counter, local photo and caption, named partner class card, optional home relationship ribbon. Default dashboard prioritizes Love Flow; existing card order and personal settings retained. Weather rendering and all 17 modes preserved. Mock regression tests only; physical iPhone test required.

## School Flow 17.0.0

Нажмите School Flow в заголовке виджета или «Обзор дня» в расписании. Обзор объединяет шкалу уроков, общие перемены, задания, оценки и контрольные. Для утреннего расчёта в school_config.json можно задать morning.walkMinutes (по умолчанию 8) и morning.rideAndWalkMinutes (25). При осадках закладываются ещё 5 минут. Оценки и вложения появляются только при наличии соответствующих данных в полученном дневнике.
