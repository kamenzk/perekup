# Перекуп-ремонтник

Откройте `index.html` напрямую или запустите `python -m http.server` из `perekup/`. Язык берётся из настроек браузера; сохранения для файла и HTTP независимы.

Иконки пересобираются командой `python icons/make-icons.py`.
При релизе меняйте версию в `CACHE` внутри `sw.js`.

В новом гараже один слот и куртка с разрывом. Купите иглу и катушку в «Мастерской», затем шейте по номерам из гаража или продайте куртку как есть. Лупа сужает оценку коллекционного лота и показывает подделку. Техника появится на уровне 2; ноутбуки из старого сейва остаются в гараже.

Выставьте вещь в гараже и проверьте вкладку «Чаты»: покупатели пишут по реальному времени, даже пока игра закрыта. Вещь занимает слот до сделки. Наценка снижает спрос, через три минуты частота откликов падает вдвое. Цену можно изменить в гараже.

В ленте 12 / 18 / 24 места базового наполнения на уровнях 1 / 2 / 3. Прокрутка до конца, кнопка «Ещё объявления» или обновление добавляют партию в 6 лотов; при обновлении на пределе 24 старые объявления уступают место новым.

На верстаке отогните обе ножки, выкрутите восемь винтов и тапните по краю. Отключите батарею до касания платы. Выберите инструмент и тапните по детали; для замены сначала снимите её крепёж. Затем верните деталь, крепёж, разъём батареи, крышку, винты и ножки. Нажмите «Включить», после чего выставьте вещь в гараже.

Оценка — в `data.js` (`trade`, `categories`), интервалы, спрос и реплики — в `chatdata.js`. Формы деталей — в `workbench.js`, переводы интерфейса — в `i18n.js`.

### Проверка миграции и верстака

В отдельном профиле браузера откройте игру и запишите тестовый сейв с объявлением старого формата:

```js
localStorage.setItem('perekup.save', JSON.stringify({
  version: 3, level: 2, repairs: 3, cash: 8000, minutes: 0, tools: ['driver', 'tester'], garage: [],
  feed: { round: 0, lots: [{
    model: 'home', fault: 'battery', symptom: 'symNoCharge', seller: 'firm',
    price: 6000, condition: 20 / 21,
  }] },
}));
location.reload();
```

После загрузки проверьте уровень 2, три учтённых ремонта, доступный второй слот и объявление в «Технике». Напишите продавцу ноутбука за 6 000 ₽ и купите ноутбук через карточку сделки в «Чатах». Проверьте тестером батарею, замените её за 1 140 ₽ (сохранённая скидка) и соберите со всеми винтами. Успешное включение добавит один ремонт, повторное включение и продажа не добавят ещё один.

### Прогресс и баланс

Уровни 2 и 3 открываются после 3 и 8 успешных ремонтов, независимо от денег. Слоты, базовая лента, инструменты и скидки покупаются отдельно. Цель — уровень 3 и 50 000 ₽. Пороги и цены настраиваются в `data.js` (`levels`, `upgrades`, `mending`, `categories`, `trade`).

`Perekup.simulate(300)` проверяет экономику без изменения сейва. Бот принимает предложения по рыночной цене без ожидания переписки, чередует быструю продажу одежды и ремонт, а с уровня 2 переключается на технику. Средняя прибыль сделки не включает инструменты; продажа как есть не считается провалом ремонта.

```js
const before = JSON.stringify(Perekup.State.value);
const stats = Perekup.simulate(300);
console.assert(stats['Сделок'] === 300 && [6, 7, 8].includes(stats['Сделок до уровня 2']) && JSON.stringify(Perekup.State.value) === before);
```

Быстрая проверка объявлений без изменения сейва:

```js
const { State, Feed, Chat } = Perekup;
State.withFresh(save => {
  const [item] = save.garage, now = Date.now();
  Chat.publish(item, 140, now);
  console.assert(!Chat.advance(null, now + 60000).size);
  Chat.publish(item, 100, now);
  Chat.advance(null, now + 61000);
  console.assert(item.forSale && save.chats.length === 2 && Chat.unread(save) >= 2 && save.minutes === 0);
  Feed.refresh();
  const lot = save.feed.lots.find(lot => lot.template === 'collectCoin'), chat = Chat.openBuy(lot, now);
  console.assert(chat.kind === 'buy' && chat === Chat.openBuy(lot, now) && !chat.tags.defect);
  Chat.respond(chat, 'collectOriginal', now);
  console.assert(chat.pendingAt >= now + 2000 && chat.pendingAt <= now + 20000);
  Chat.advance(null, now + 20000);
  console.assert(chat.step === 1 && chat.unread > 0 && !chat.pendingAt && chat.messages[1].kind === 'detail');
});
```

Быстрая проверка ленты без изменения сейва:

```js
const { State, Feed, UI } = Perekup;
State.withFresh(save => {
  Feed.refresh();
  console.assert(save.perks.slots === 1 && save.garage[0].defects.includes('tear'));
  console.assert(save.feed.lots.length === 12 && save.feed.lots.every(lot => lot.category !== 'tech'));
  for (const size of [18, 24]) console.assert(Feed.more() && save.feed.lots.length === size);
  console.assert(!Feed.more() && new Set(save.feed.lots.map(lot => lot.nick)).size === 24);
  console.assert(new Set(save.feed.lots.map(lot => `${UI.title(lot)}|${lot.price}`)).size === 24);
});
```
