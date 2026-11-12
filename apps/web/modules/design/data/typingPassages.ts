import type { TypingTextKind } from "@/modules/design/lib/typing/engine"

export type TypingSourceId = "en" | "zh" | "code"

export const TYPING_SOURCE_KIND: Readonly<Record<TypingSourceId | "custom", TypingTextKind>> = {
  en: "prose",
  zh: "prose",
  code: "multiline",
  custom: "multiline",
}

/** 内置练习文本；中文选用古文名篇与原创短句 */
export const TYPING_PASSAGES: Readonly<Record<TypingSourceId, readonly string[]>> = {
  en: [
    "The quick brown fox jumps over the lazy dog. Pack my box with five dozen liquor jugs. How vexingly quick daft zebras jump!",
    "A good keyboard disappears under your fingers. You stop thinking about the keys and start thinking about the words, and the rhythm of each press becomes a quiet kind of music.",
    "Every keycap tells a small story: the color of a late summer sky, the shape of a favorite letter, the weight of a word you type a hundred times a day.",
    "Practice slowly at first. Accuracy builds speed, but speed rarely builds accuracy. Keep your wrists relaxed, your eyes on the screen, and let your fingers find their way home.",
    "Mechanical switches come in many flavors: linear ones glide smoothly, tactile ones offer a gentle bump, and clicky ones announce every keystroke with a crisp, satisfying sound.",
    "On a quiet morning, the coffee was still warm when she opened her laptop, stretched her fingers, and began to write the first line of a story she had carried for years.",
  ],
  zh: [
    "晋太元中，武陵人捕鱼为业。缘溪行，忘路之远近。忽逢桃花林，夹岸数百步，中无杂树，芳草鲜美，落英缤纷。",
    "至若春和景明，波澜不惊，上下天光，一碧万顷；沙鸥翔集，锦鳞游泳；岸芷汀兰，郁郁青青。",
    "此地有崇山峻岭，茂林修竹，又有清流激湍，映带左右，引以为流觞曲水，列坐其次。",
    "学而时习之，不亦说乎？有朋自远方来，不亦乐乎？人不知而不愠，不亦君子乎？",
    "一把好用的键盘，会让人忘记它的存在。手指落下的那一刻，思绪就已经变成了文字。",
    "设计键帽就像给每一个字母挑选一件衣服：颜色要和谐，字体要清晰，整体还要有自己的性格。",
  ],
  code: [
    "function greet(name: string): string {\n  return \"Hello, \" + name + \"!\";\n}",
    "def fib(n):\n    a, b = 0, 1\n    for _ in range(n):\n        a, b = b, a + b\n    return a",
    "const keys = layout.rows.flatMap((row) => row.keys);\nconsole.log(`total: ${keys.length}`);",
    ".keycap:active {\n  transform: translateY(2px);\n  box-shadow: 0 1px 0 #00000040;\n}",
  ],
}
