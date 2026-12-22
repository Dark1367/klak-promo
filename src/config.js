// Адрес магазина KLAK. Если магазин лежит в другом месте, поменяйте только эту строку
export const SHOP_URL = 'https://dark1367.github.io/kr5-react-shop'

export const LINKS = {
  buy: `${SHOP_URL}/catalog/klak-75-pro`,
  builder: `${SHOP_URL}/builder`,
}

// Характеристики взяты из public/products.json магазина
export const SWITCHES = {
  'lime-linear': { name: 'Lime Linear', kind: 'linear', type: 'линейный', force: 45, travel: 3.8, act: 2.0, loud: 'тихий', color: '#c8ff3d', about: 'Плавный ход без ступеньки и щелчка' },
  'coral-tactile': { name: 'Coral Tactile', kind: 'tactile', type: 'тактильный', force: 55, travel: 4.0, act: 2.0, loud: 'средний', color: '#ff7a59', about: 'В начале хода чувствуется ступенька' },
  'ice-clicky': { name: 'Ice Clicky', kind: 'clicky', type: 'кликающий', force: 60, travel: 4.0, act: 2.2, loud: 'громкий', color: '#7cc7ff', about: 'Отчётливый щелчок на каждое нажатие' },
}

export const CAPS = {
  graphite: { name: 'Graphite', price: 4290, about: 'PBT 1,5 мм, надписи double-shot' },
  lime: { name: 'Lime Pop', price: 4590, about: 'PBT 1,4 мм, надписи dye-sub' },
  retro: { name: 'Retro Beige', price: 4890, about: 'PBT 1,5 мм, надписи dye-sub' },
}

export const comma = (n, digits = 1) => n.toFixed(digits).replace('.', ',')
export const rub = (n) => `${n.toLocaleString('ru-RU')}\u00a0₽`
