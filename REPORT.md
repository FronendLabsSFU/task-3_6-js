# Отчёт по лабораторной 3.6. DeskLab Remote

Этот файл объясняет код работы 3.6 так, чтобы по нему можно было ответить на вопросы и показать нужные места. Сначала был перенос из 3.2–3.5, затем реализованы `api.js`, `debounce.js`, `loadCatalog()`, `handleSearchInput()` и `handleLoadMore()`.

## Что нужно было сделать

Локальный массив товаров заменён учебным HTTP API. Каталог теперь:

1. берёт товары с `/api/products`;
2. передаёт поиск, категорию, наличие и сортировку query-параметрами;
3. показывает loading / empty / error;
4. ждёт паузу после ввода поиска через debounce;
5. отменяет ненужный запрос;
6. не даёт устаревшему ответу перезаписать актуальный;
7. догружает следующую страницу кнопкой «Загрузить ещё»;
8. при ошибке догрузки сохраняет уже показанные товары;
9. продолжает хранить фильтры в URL и корзину в `localStorage`.

## Как запускать

```bash
cd starter
npm start
```

Открыть `http://127.0.0.1:4173`.

## Что прокликать на защите

1. После открытия: loading, затем 6 карточек, в статистике найдено `30`.
2. Категории в select приходят с сервера, рядом число товаров.
3. «Загрузить ещё»: становится 12 карточек, подпись «Загружено 12 из 30. Страница 2 из 5».
4. Категория, наличие, сортировка сразу меняют URL и перезагружают каталог.
5. Поиск: URL обновляется на каждую букву, запрос уходит примерно через 350 мс после последней.
6. Поиск `zzzz-no-such-product`: пустой результат, не ошибка.
7. Сценарий `error`: блок ошибки и retry.
8. Сценарий `next-error`: первая страница остаётся, под кнопкой ошибка догрузки.
9. Back после смены категории возвращает прошлые фильтры и заново грузит каталог.
10. Добавление в корзину, `+`/`−`, промокод, reload — корзина восстанавливается.

## Три запроса: products, categories, lookup

В работе три разных endpoint.

### 1. `GET /api/products`

Основной каталог. Его собирает `createProductsUrl()` и вызывает `getProducts()`.

Пример:

```text
/api/products?query=wireless&category=mice&stock=1&sort=price-asc&page=1&limit=6
```

Ответ содержит не только товары:

- `items` — одна страница, максимум 6 штук;
- `summary` — статистика всей найденной выборки, не только текущей страницы;
- `pagination` — `page`, `totalPages`, `totalItems`, `hasNextPage`.

Фильтрацию делает сервер. Браузер больше не гоняет весь массив через `selectProducts()`.

### 2. `GET /api/categories`

Нужен при старте. `loadCategories()` заполняет `<select>` реальными категориями и количеством товаров. Если запрос упал, включается запасной список из `CATEGORY_META`.

### 3. `GET /api/products/lookup?ids=1,4`

Нужен для восстановления корзины. В `localStorage` хранятся только `productId` и `quantity`. Названия, цены и остатки могли измениться, поэтому `restoreCart()` запрашивает актуальные товары по id и передаёт их в `hydrateCart()`.

Пустой список id на сервер не отправляется: `getProductsByIds()` сразу возвращает `{ items: [] }`.

## Что такое bootstrap

`bootstrap()` — стартовая функция приложения. Она выполняется один раз при загрузке страницы:

1. рисует текущий `state`;
2. ждёт категории с сервера;
3. читает фильтры из URL уже с актуальным списком категорий;
4. синхронизирует форму;
5. параллельно по смыслу запускает восстановление корзины и первую загрузку каталога.

Категории нужно получить до чтения URL: иначе `category=audio` нельзя проверить по списку доступных значений.

## replace и append

У `loadCatalog()` два режима.

`mode: "replace"` — новая выборка с первой страницы. Так работают открытие, фильтры, поиск, retry, popstate, смена сценария. Старые карточки очищаются, `status = "loading"`.

`mode: "append"` — догрузка следующей страницы. Старые `items` не очищаются, основной `status` остаётся успешным, включается `isLoadingMore`. Номер страницы считается как `state.catalog.page + 1`, но в state новая страница записывается только после успешного ответа.

`replace` ещё встречается в History API: поиск пишет URL через `replaceState()`, чтобы каждая буква не становилась отдельным шагом Back. Это другой `replace`, не режим каталога.

## Зачем в state появилось много ключей

В 3.4 каталог был локальным, поэтому хватало `filters` и `cart`. В 3.6 каталог асинхронный, и интерфейсу нужно помнить весь жизненный цикл запроса:

```js
catalog: {
  status: "idle",
  items: [],
  summary: null,
  page: 0,
  totalPages: 0,
  totalItems: 0,
  hasNextPage: false,
  error: null,
  isLoadingMore: false,
  loadMoreError: null,
  requestPath: "",
}
```

Зачем каждый ключ:

- `status` — какой блок показать: idle / loading / success / empty / error;
- `items` — уже загруженные товары, в том числе со всех догруженных страниц;
- `summary` — серверная статистика всей выборки;
- `page`, `totalPages`, `totalItems`, `hasNextPage` — пагинация;
- `error` — ошибка первой страницы, когда показывать нечего;
- `isLoadingMore` — идёт догрузка, карточки остаются на экране, кнопка disabled;
- `loadMoreError` — ошибка только следующей страницы;
- `requestPath` — путь запроса для панели проверки.

Отдельно есть `cartStatus`: корзина восстанавливается своим запросом lookup и может быть `loading` / `success` / `error` независимо от каталога.

`catalogRequestController` хранится вне state: это инструмент отмены, а не данные для render.

## Что делает append внутри loadCatalog

После успешного ответа:

```js
const items = isAppend
  ? [...state.catalog.items, ...result.items]
  : result.items;
```

`append` склеивает старые карточки с новой страницей. Поэтому «Загрузить ещё» не стирает первую страницу. Если итоговый массив пустой, статус `empty`, иначе `success`.

Если догрузка упала, `items` не трогаются:

```js
isLoadingMore: false,
loadMoreError: getErrorMessage(error),
```

## Гибридное восстановление корзины

Гибрид здесь такой: корзина хранится локально, а актуальные поля товара берутся с сервера.

1. `readCartSnapshot()` читает из `localStorage` только `{ items: [{ productId, quantity }], promoCode }`.
2. Если snapshot пустой, корзина сразу становится пустой, lookup не нужен.
3. Иначе `getProductsByIds(ids)` вызывает `/api/products/lookup?ids=...`.
4. `hydrateCart(snapshot, result.items)` собирает полноценные позиции: `title`, `price`, `stock`, `quantity`.
5. Количество обрезается по текущему остатку, товары без остатка выкидываются.
6. Обновлённый snapshot снова пишется в storage.

Почему так: в 3.4 товары были в локальном массиве, и storage можно было сразу превратить в корзину. В 3.6 полного каталога в браузере нет, поэтому без lookup нельзя узнать текущие название, цену и остаток.

## Как работает debounce

`debounce(callback, 350)` возвращает новую функцию. Внутри замыкания хранится `timeoutId`.

```js
export function debounce(callback, delay) {
  let timeoutId;

  return (...args) => {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => {
      callback(...args);
    }, delay);
  };
}
```

Каждый новый вызов отменяет предыдущий таймер. Callback выполнится один раз, через 350 мс после последнего вызова.

Как это показать:

1. В Console можно выполнить:

```js
const delayed = ((callback, delay) => {
  let timeoutId;
  return (...args) => {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => callback(...args), delay);
  };
})(() => console.log("вызов"), 350);
delayed();
delayed();
delayed();
```

Через 350 мс появится один «вызов».

2. На странице быстро набрать `wireless`. В Network должен уйти один запрос `/api/products?query=wireless...`, а не запрос на каждую букву. URL при этом меняется сразу.

Поиск не вызывает `loadCatalog()` напрямую. `handleSearchInput()` делает:

```js
commitFilters(readCatalogOptions(), "replace", { debounced: true });
```

Дальше готовый `commitFilters()`:

1. сохраняет фильтры в state;
2. пишет URL через `replaceState()`;
3. отменяет текущий запрос;
4. вызывает `debouncedReloadCatalog()`.

## createProductsUrl и getProducts

`createProductsUrl()` собирает URL через `URL` и `searchParams`, без склейки строк.

Правила:

- пустой `query` не передаётся;
- `category=all` не передаётся;
- `stock=1` передаётся только если включён фильтр наличия;
- `sort=default` не передаётся;
- `page` и `limit` передаются всегда;
- `scenario` передаётся только если это не `normal`.

`getProducts()` отделяет `signal` от остальных параметров и вызывает `requestJson(url, { signal })`.

`requestJson()` перенесён из 3.5 без изменений.

## Цепочка loadCatalog

1. Если `append` и следующей страницы нет или догрузка уже идёт — выход.
2. `catalogRequestController?.abort()`.
3. Новый `AbortController`.
4. Считается `page`: для replace это `1`, для append — `state.catalog.page + 1`.
5. Собираются `requestParams` и `requestUrl`.
6. Для replace state ставится в `loading` и очищается. Для append только `isLoadingMore = true`.
7. `render(state)`.
8. `await getProducts(...)`.
9. Если controller уже не текущий — выход.
10. items заменяются или дополняются, в state пишутся summary и pagination.
11. `AbortError` игнорируется.
12. Ошибка replace очищает каталог и ставит `error`. Ошибка append оставляет карточки и пишет `loadMoreError`.
13. В `finally` controller обнуляется, только если он всё ещё текущий.

## Что изменилось в перенесённом коде

- `readCatalogOptions()` и `syncFilterControls()` экспортируются из `render.js`.
- В карточке появились `description` и `accent`. `dataset.category` больше не ставится, иначе CSS категории перекроет цвет accent.
- Кнопка «В корзину» блокируется, когда количество уже равно остатку.
- В корзине кнопка `+` отключается при `quantity >= stock`.
- `renderCatalog()` только создаёт карточки. Видимостью empty/loading/error управляет готовый `renderCatalogView()`.
- Товар для корзины ищется в `state.catalog.items`, а не в локальном массиве.
- `handlePopState()` после чтения URL вызывает `loadCatalog({ mode: "replace" })`, а не локальный `render()`.
- Storage теперь возвращает snapshot: `readCartSnapshot()` / `writeCartSnapshot()`.

## Короткий ответ на устный вопрос

В 3.6 каталог стал серверным. Есть три запроса: products для страницы каталога, categories для фильтра, lookup для восстановления корзины. `bootstrap` поднимает категории, URL и корзину. `replace` начинает выборку заново, `append` дописывает следующую страницу. В state много ключей, потому что нужно помнить статус сети, пагинацию и отдельную ошибку догрузки. Debounce откладывает только запрос поиска, URL обновляется сразу. Корзина гибридная: id и quantity локальные, актуальные данные товара приходят с API.
