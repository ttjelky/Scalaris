// Колір аватара без фото: у кожної людини свій і завжди той самий.
// Лайм сюди не входить — на карті він означає «я».
const TONES = ['--person-1', '--person-2', '--person-3', '--person-4', '--person-5', '--person-6'];

export function personTone(id) {
  return `var(${TONES[Math.abs(Number(id) || 0) % TONES.length]})`;
}
