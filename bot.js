const { Telegraf, Markup } = require('telegraf');
const axios = require('axios');
const TELEGRAM_TOKEN = ''; // Твой токен для бота
const WIKI_KEY = ''; // Твой код от Wikimapia API
const bot = new Telegraf(TELEGRAM_TOKEN);
const masks = ['убеж', 'заброш', 'брош', 'бомб', 'вент', 'зсго'];
const categories = {
    '🛡️ Убежища': 44690,
    '🌀 Вентшахты': 45396,
    '🚧 Заброшки': 2390,
    '🌐 Всё подряд': null
};
const userState = {};
const mainMenu = Markup.keyboard([
    ['🛡️ Убежища', '🌀 Вентшахты'],
    ['🚧 Заброшки', '🌐 По кодам']
]).resize();
bot.start((ctx) => {
    ctx.reply('Выбери категорию поиска, а затем пришли локацию:', mainMenu);
});
bot.hears(Object.keys(categories), (ctx) => {
    const choice = ctx.message.text;
    userState[ctx.from.id] = categories[choice];
    ctx.reply(`Выбрано: ${choice}. Теперь присылай локацию.`);
});
bot.on('location', async (ctx) => {
    const { latitude, longitude } = ctx.message.location;
    const selectedCat = userState[ctx.from.id];
    try {
        const offset = 0.05;
        const bbox = `${longitude - offset},${latitude - offset},${longitude + offset},${latitude + offset}`;
        const params = {
            function: 'box',
            key: WIKI_KEY,
            bbox: bbox,
            format: 'json',
            language: 'ru',
            count: 100,
            data_blocks: 'location'
        };
        if (selectedCat) {
            params.category = selectedCat;
        }
        const response = await axios.get('http://api.wikimapia.org/', { params });
        if (!response.data || !response.data.folder) {
            return ctx.reply('Ничего не найдено.');
        }
        let filtered = response.data.folder;
        if (!selectedCat) {
            filtered = response.data.folder.filter(obj => {
                const name = (obj.name || "").toLowerCase();
                return masks.some(m => name.includes(m));
            });
        }
        if (filtered.length === 0) {
            return ctx.reply('Объектов по этой категории поблизости нет.');
        }
        let report = `**Найдено объектов: ${filtered.length}**\n\n`;
        filtered.slice(0, 40).forEach((p, i) => {
            let latObj = p.location ? parseFloat(p.location.lat) : (parseFloat(p.north) + parseFloat(p.south)) / 2;
            let lonObj = p.location ? parseFloat(p.location.lon) : (parseFloat(p.east) + parseFloat(p.west)) / 2;
            
            if (isNaN(latObj)) { latObj = p.lat; lonObj = p.lon; }

            if (!isNaN(latObj) && !isNaN(lonObj)) {
                // Точка на карте вместо маршрута
                const yNavi = `https://yandex.ru/maps/?pt=${lonObj},${latObj}&z=16&l=map`;
                report += `${i + 1}. **${p.name || 'Без названия'}**\n[Точка на Яндекс.Картах](${yNavi})\n\n`;
            }
        });
        await ctx.replyWithMarkdown(report, { disable_web_page_preview: true });
    } catch (e) {
        console.error('Ошибка:', e.message);
        ctx.reply('Ошибка при получении данных.');
    }
});
bot.launch().then(() => console.log('Бот запущен на категориях'));