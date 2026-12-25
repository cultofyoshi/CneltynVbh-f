# Зависимости PARADOX 1.6.4

## Сборка Android

Среда проверки — Windows, JDK 17, Android SDK 36, минимальный API 23. Плагины com.android.application и com.android.library 8.13.2, org.jetbrains.kotlin.android 2.1.0. Gradle 8.13. Сверены [официальные суммы Gradle](https://gradle.org/release-checksums/) для wrapper JAR и ZIP. В android/gradle/wrapper/gradle-wrapper.properties добавлен distributionSha256Sum для новой загрузки дистрибутива. При замене версии проверяйте оба файла до запуска wrapper.

| Компонент | Версия |
|---|---|
| com.google.zxing:core | 3.5.3 |
| io.letary:lecodes-sdk-core | 2.14.10 |
| androidx.core:core-ktx | 1.18.0 |
| androidx.appcompat:appcompat | 1.7.1 |
| com.squareup.okhttp3:okhttp | 4.12.0 |

Приложение использует ZXing и модуль lecodes-runtime. Последний объявляет оставшиеся четыре библиотеки. AAR LeCodes загружается из GitHub Releases поставщика. Его встроенные нативные зависимости не раскрываются в графе Gradle. Для воспроизведения списка из android выполните `./gradlew --offline :app:dependencies --configuration releaseRuntimeClasspath` после наполнения кэша. В Windows используйте gradlew.bat. Отчёт отражает разрешённые версии, включая стандартную библиотеку Kotlin. Пустые ограничения версий отдельно не считаются.

<details>
<summary>Gradle · остальные 49 артефактов releaseRuntimeClasspath</summary>

~~~text
androidx.activity:activity:1.8.0
androidx.annotation:annotation:1.8.1
androidx.annotation:annotation-experimental:1.4.1
androidx.annotation:annotation-jvm:1.8.1
androidx.appcompat:appcompat-resources:1.7.1
androidx.arch.core:core-common:2.2.0
androidx.arch.core:core-runtime:2.2.0
androidx.collection:collection:1.4.2
androidx.collection:collection-jvm:1.4.2
androidx.concurrent:concurrent-futures:1.1.0
androidx.core:core:1.18.0
androidx.core:core-viewtree:1.0.0
androidx.cursoradapter:cursoradapter:1.0.0
androidx.customview:customview:1.0.0
androidx.drawerlayout:drawerlayout:1.0.0
androidx.emoji2:emoji2:1.3.0
androidx.emoji2:emoji2-views-helper:1.3.0
androidx.fragment:fragment:1.5.4
androidx.interpolator:interpolator:1.0.0
androidx.lifecycle:lifecycle-common:2.6.2
androidx.lifecycle:lifecycle-livedata:2.6.2
androidx.lifecycle:lifecycle-livedata-core:2.6.2
androidx.lifecycle:lifecycle-process:2.6.2
androidx.lifecycle:lifecycle-runtime:2.6.2
androidx.lifecycle:lifecycle-viewmodel:2.6.2
androidx.lifecycle:lifecycle-viewmodel-savedstate:2.6.2
androidx.loader:loader:1.0.0
androidx.profileinstaller:profileinstaller:1.3.1
androidx.resourceinspection:resourceinspection-annotation:1.0.1
androidx.savedstate:savedstate:1.2.1
androidx.startup:startup-runtime:1.1.1
androidx.tracing:tracing:1.2.0
androidx.vectordrawable:vectordrawable:1.1.0
androidx.vectordrawable:vectordrawable-animated:1.1.0
androidx.versionedparcelable:versionedparcelable:1.1.1
androidx.viewpager:viewpager:1.0.0
com.google.guava:listenablefuture:1.0
com.squareup.okio:okio:3.6.0
com.squareup.okio:okio-jvm:3.6.0
org.jetbrains.kotlin:kotlin-stdlib:2.1.20
org.jetbrains.kotlin:kotlin-stdlib-common:2.1.20
org.jetbrains.kotlin:kotlin-stdlib-jdk7:1.9.10
org.jetbrains.kotlin:kotlin-stdlib-jdk8:1.9.10
org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0
org.jetbrains.kotlinx:kotlinx-coroutines-bom:1.9.0
org.jetbrains.kotlinx:kotlinx-coroutines-core:1.9.0
org.jetbrains.kotlinx:kotlinx-coroutines-core-jvm:1.9.0
org.jetbrains:annotations:23.0.0
org.jspecify:jspecify:1.0.0
~~~
</details>

## Node.js и CI

Проверено с Node.js 26.13.1 и npm 11.20.0. Локальный сервер использует встроенные модули Node.js. Ollama — отдельный процесс. Облачные привязки Workers AI и D1 предоставляются средой Worker.

| Область | Прямые средства разработки | Файл |
|---|---|---|
| LeCodes | CLI, SDK и Headless 2.0.3, Renderer 1.2.0, @napi-rs/canvas 0.1.100, TypeScript 5.9.3 | [tooling/package-lock.json](tooling/package-lock.json) |
| Worker | @cloudflare/workers-types 5.20261217.1, Wrangler 4.176.0, TypeScript 5.9.3 | [cloud/package-lock.json](cloud/package-lock.json) |

В tooling зафиксированы версии из локальной установки LeCodes. У всех 118 записей сохранены исходные версии и integrity. SDK указан явно, поскольку его декларации необходимы для CI. Вручную обновлять .lecodes/tools для этого не требуется. После `npm ci --prefix tooling --ignore-scripts` доступны команды из tooling/node_modules/.bin. Для чистого проекта скопируйте global.d.ts, host.d.ts и каталог types из tooling/node_modules/lecodes-sdk/dist в .lecodes/types. Проверки npm audit для tooling и cloud вернули 0 известных замечаний. Это не проверка содержимого AAR, плагинов Gradle или серверных моделей.

Списки ниже включают опциональные пакеты других платформ. Фактическое число установленных пакетов зависит от ОС. Для обновления меняйте один совместимый набор, сверяйте источник и integrity, проверяйте итоговый граф и повторяйте тесты и сборку. Не применяйте автоматическое принудительное обновление.

<details>
<summary>tooling · 112 транзитивных записей</summary>

~~~text
@borewit/text-codec@0.2.3
@jimp/core@1.7.0
@jimp/diff@1.7.0
@jimp/file-ops@1.7.0
@jimp/js-bmp@1.7.0
@jimp/js-gif@1.7.0
@jimp/js-jpeg@1.7.0
@jimp/js-png@1.7.0
@jimp/js-tiff@1.7.0
@jimp/plugin-blit@1.7.0
@jimp/plugin-blur@1.7.0
@jimp/plugin-circle@1.7.0
@jimp/plugin-color@1.7.0
@jimp/plugin-contain@1.7.0
@jimp/plugin-cover@1.7.0
@jimp/plugin-crop@1.7.0
@jimp/plugin-displace@1.7.0
@jimp/plugin-dither@1.7.0
@jimp/plugin-fisheye@1.7.0
@jimp/plugin-flip@1.7.0
@jimp/plugin-hash@1.7.0
@jimp/plugin-mask@1.7.0
@jimp/plugin-print@1.7.0
@jimp/plugin-quantize@1.7.0
@jimp/plugin-resize@1.7.0
@jimp/plugin-rotate@1.7.0
@jimp/plugin-threshold@1.7.0
@jimp/types@1.7.0
@jimp/utils@1.7.0
@letary/chisel-darwin-arm64@0.13.0
@letary/chisel-darwin-x64@0.13.0
@letary/chisel-linux-arm64@0.13.0
@letary/chisel-linux-x64@0.13.0
@letary/chisel-win32-x64@0.13.0
@letary/chisel@0.13.0
@mapbox/jsonlint-lines-primitives@2.0.3
@mapbox/point-geometry@1.1.0
@mapbox/tiny-sdf@2.3.0
@mapbox/unitbezier@1.0.0
@mapbox/vector-tile@3.0.0
@maplibre/geojson-vt@7.0.1
@maplibre/maplibre-gl-style-spec@26.11.0
@maplibre/mlt@1.3.0
@maplibre/vt-pbf@4.3.3
@napi-rs/canvas-android-arm64@0.1.100
@napi-rs/canvas-darwin-arm64@0.1.100
@napi-rs/canvas-darwin-x64@0.1.100
@napi-rs/canvas-linux-arm-gnueabihf@0.1.100
@napi-rs/canvas-linux-arm64-gnu@0.1.100
@napi-rs/canvas-linux-arm64-musl@0.1.100
@napi-rs/canvas-linux-riscv64-gnu@0.1.100
@napi-rs/canvas-linux-x64-gnu@0.1.100
@napi-rs/canvas-linux-x64-musl@0.1.100
@napi-rs/canvas-win32-arm64-msvc@0.1.100
@napi-rs/canvas-win32-x64-msvc@0.1.100
@tokenizer/inflate@0.4.1
@tokenizer/token@0.3.0
@types/geojson@7946.0.16
@types/node@16.9.1
any-base@1.1.0
await-to-js@3.0.0
bidi-js@1.1.0
bmp-ts@1.2.0
debug@4.4.3
earcut@3.2.4
exif-parser@0.1.12
file-type@21.3.4
gifwrap@0.10.1
gl-matrix@3.4.4
ieee754@1.2.1
image-q@4.0.0
jimp@1.7.0
jpeg-js@0.4.4
json-stringify-pretty-compact@4.0.0
kdbush@4.1.0
lecodes-gl-lite@2.0.3
lecodes-viewer-lite@1.2.0
lecodes-web-canvas@2.0.3
lecodes-web-runtime@2.0.3
lecodes-web-shared@2.0.3
maplibre-gl@6.20.0
mime@3.0.0
minimist@1.2.8
ms@2.1.3
murmurhash-js@1.0.0
ogl@1.0.11
omggif@1.0.10
pako@1.0.11
parse-bmfont-ascii@1.0.6
parse-bmfont-binary@1.0.6
parse-bmfont-xml@1.1.6
pbf@5.2.1
pixelmatch@5.3.0
pngjs@6.0.0
pngjs@7.0.0
potpack@2.1.0
protocol-buffers-schema@3.6.1
quickselect@3.0.0
require-from-string@2.0.2
sax@1.6.1
simple-xml-to-json@1.2.7
strtok3@10.8.0
tinycolor2@1.6.0
tinyqueue@3.0.0
token-types@6.2.0
uint8array-extras@1.6.0
utif2@4.1.0
xml-parse-from-string@1.0.1
xml2js@0.5.0
xmlbuilder@11.0.1
zod@4.6.7
zustand@5.1.0
~~~
</details>

<details>
<summary>cloud · 136 транзитивных записей</summary>

~~~text
@cloudflare/kv-asset-handler@0.5.1
@cloudflare/unenv-preset@2.16.2
@cloudflare/workerd-darwin-64@1.20261216.1
@cloudflare/workerd-darwin-arm64@1.20261216.1
@cloudflare/workerd-linux-64@1.20261216.1
@cloudflare/workerd-linux-arm64@1.20261216.1
@cloudflare/workerd-windows-64@1.20261216.1
@cloudflare/workers-types@5.20261216.1
@cloudflare/workers-types@5.20261216.1
@cloudflare/workers-utils@0.67.0
@cspotcode/source-map-support@0.8.1
@emnapi/runtime@1.11.3
@esbuild/aix-ppc64@0.28.2
@esbuild/android-arm64@0.28.2
@esbuild/android-arm@0.28.2
@esbuild/android-x64@0.28.2
@esbuild/darwin-arm64@0.28.2
@esbuild/darwin-x64@0.28.2
@esbuild/freebsd-arm64@0.28.2
@esbuild/freebsd-x64@0.28.2
@esbuild/linux-arm64@0.28.2
@esbuild/linux-arm@0.28.2
@esbuild/linux-ia32@0.28.2
@esbuild/linux-loong64@0.28.2
@esbuild/linux-mips64el@0.28.2
@esbuild/linux-ppc64@0.28.2
@esbuild/linux-riscv64@0.28.2
@esbuild/linux-s390x@0.28.2
@esbuild/linux-x64@0.28.2
@esbuild/netbsd-arm64@0.28.2
@esbuild/netbsd-x64@0.28.2
@esbuild/openbsd-arm64@0.28.2
@esbuild/openbsd-x64@0.28.2
@esbuild/openharmony-arm64@0.28.2
@esbuild/sunos-x64@0.28.2
@esbuild/win32-arm64@0.28.2
@esbuild/win32-ia32@0.28.2
@esbuild/win32-x64@0.28.2
@img/colour@1.1.0
@img/sharp-darwin-arm64@0.35.5
@img/sharp-darwin-x64@0.35.5
@img/sharp-freebsd-wasm32@0.35.5
@img/sharp-libvips-darwin-arm64@1.3.4
@img/sharp-libvips-darwin-x64@1.3.4
@img/sharp-libvips-linux-arm64@1.3.4
@img/sharp-libvips-linux-arm@1.3.4
@img/sharp-libvips-linux-ppc64@1.3.4
@img/sharp-libvips-linux-riscv64@1.3.4
@img/sharp-libvips-linux-s390x@1.3.4
@img/sharp-libvips-linux-x64@1.3.4
@img/sharp-libvips-linuxmusl-arm64@1.3.4
@img/sharp-libvips-linuxmusl-x64@1.3.4
@img/sharp-linux-arm64@0.35.5
@img/sharp-linux-arm@0.35.5
@img/sharp-linux-ppc64@0.35.5
@img/sharp-linux-riscv64@0.35.5
@img/sharp-linux-s390x@0.35.5
@img/sharp-linux-x64@0.35.5
@img/sharp-linuxmusl-arm64@0.35.5
@img/sharp-linuxmusl-x64@0.35.5
@img/sharp-wasm32@0.35.5
@img/sharp-webcontainers-wasm32@0.35.5
@img/sharp-win32-arm64@0.35.5
@img/sharp-win32-ia32@0.35.5
@img/sharp-win32-x64@0.35.5
@jridgewell/resolve-uri@3.1.3
@jridgewell/sourcemap-codec@1.6.0
@jridgewell/trace-mapping@0.3.9
@poppinss/colors@4.1.6
@poppinss/dumper@0.6.5
@poppinss/exception@1.2.3
@sindresorhus/is@7.2.0
@speed-highlight/core@1.2.24
@types/node-fetch@2.6.13
@types/node@18.19.130
@types/ws@8.5.10
@types/yargs-parser@21.0.3
@types/yargs@17.0.24
abort-controller@3.0.0
agentkeepalive@4.6.0
asynckit@0.4.0
call-bind-apply-helpers@1.0.2
chalk@5.3.0
cloudflare@5.2.0
combined-stream@1.0.8
cookie@1.1.1
delayed-stream@1.0.0
detect-libc@2.1.2
devtools-protocol@0.0.1182435
dotenv@16.3.1
dunder-proto@1.0.1
error-stack-parser-es@1.0.5
es-define-property@1.0.1
es-errors@1.3.0
es-object-atoms@1.1.2
es-set-tostringtag@2.1.0
esbuild@0.28.2
event-target-shim@5.0.1
form-data-encoder@1.7.2
form-data@4.0.7
formdata-node@4.4.1
fsevents@2.3.3
function-bind@1.1.2
get-intrinsic@1.3.0
get-proto@1.0.1
gopd@1.2.0
has-symbols@1.1.0
has-tostringtag@1.0.2
hasown@2.0.4
humanize-ms@1.2.1
kleur@4.1.5
math-intrinsics@1.1.0
mime-db@1.52.0
mime-types@2.1.35
miniflare@5.20261216.0
ms@2.1.3
node-domexception@1.0.0
node-fetch@2.7.0
path-to-regexp@6.3.0
pathe@2.0.3
semver@7.8.6
sharp@0.35.5
supports-color@10.2.2
tr46@0.0.3
tslib@2.9.1
undici-types@5.26.5
undici@8.13.1
unenv@2.0.0-rc.24
web-streams-polyfill@4.0.0-beta.3
webidl-conversions@3.0.1
whatwg-url@5.0.0
workerd@1.20261216.1
ws@8.23.1
youch-core@0.3.3
youch@4.1.0-beta.10
zod@4.6.6
~~~
</details>
