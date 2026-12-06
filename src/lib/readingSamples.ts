import type { FuriganaSegment, JlptLevel } from "./types";
import type { ReadingPassage, ReadingSentence } from "./reading";

/* Ready-made passages used when there is no Gemini key or the model can't be reached.
   Segments are written "word|reading" (reading only on words with kanji) and split on spaces. */

function s(spec: string, english: string): ReadingSentence {
  const segments: FuriganaSegment[] = spec.split(" ").map((part) => {
    const [text, reading] = part.split("|");
    return reading ? { text, reading } : { text };
  });
  return { segments, plain: segments.map((x) => x.text).join(""), english };
}

const SAMPLE_N5: Omit<ReadingPassage, "id" | "level"> = {
  genre: "daily-life",
  title: "わたしの日曜日",
  titleEn: "My Sunday",
  paragraphs: [
    [
      s("わたし は 毎週|まいしゅう 日曜日|にちようび に 公園|こうえん へ 行|い きます 。", "Every Sunday I go to the park."),
      s("公園|こうえん は 家|いえ から 歩|ある いて 十分|じゅっぷん です 。", "The park is a ten-minute walk from my house."),
    ],
    [
      s("朝|あさ 、 友達|ともだち と いっしょ に 走|はし ります 。", "In the morning I run with a friend."),
      s("それから 、 小|ちい さい 店|みせ で コーヒー を 飲|の みます 。", "After that, we drink coffee at a small shop."),
      s("店|みせ の コーヒー は 安|やす くて 、 とても おいしい です 。", "The coffee there is cheap and very good."),
    ],
    [
      s("午後|ごご は 家|いえ で 本|ほん を 読|よ みます 。", "In the afternoon I read a book at home."),
      s("日曜日|にちようび は 一番|いちばん 好|す きな 日|ひ です 。", "Sunday is my favourite day."),
    ],
  ],
  choiceQuestions: [
    {
      kind: "main-idea",
      question: "この文章は何についてですか。",
      questionEn: "What is this passage about?",
      options: ["わたしの日曜日", "わたしの仕事", "公園の店", "友達の家"],
      answerIndex: 0,
      explanationEn: "The whole passage follows the writer's Sunday, from the morning run to reading at home.",
    },
    {
      kind: "detail",
      question: "公園まで歩いて何分ですか。",
      questionEn: "How many minutes is the walk to the park?",
      options: ["五分", "十分", "十五分", "二十分"],
      answerIndex: 1,
      explanationEn: "「家から歩いて十分です」: ten minutes on foot.",
    },
    {
      kind: "nuance",
      question: "店のコーヒーはどうですか。",
      questionEn: "What is the shop's coffee like?",
      options: ["高くて、おいしい", "安くて、まずい", "安くて、おいしい", "高くて、まずい"],
      answerIndex: 2,
      explanationEn: "「安くて、とてもおいしい」: cheap, and very good. The て-form joins the two adjectives.",
    },
  ],
  essayQuestions: [
    {
      prompt: "あなたは日曜日に何をしますか。二つか三つの文で書いてください。",
      promptEn: "What do you do on Sundays? Write two or three sentences.",
      modelAnswer: "日曜日はたいてい家で休みます。午後は友達と買い物に行きます。",
      keyPoints: ["Says at least one Sunday activity", "Uses ます-form verbs", "Two or more sentences"],
    },
  ],
};

const SAMPLE_N3: Omit<ReadingPassage, "id" | "level"> = {
  genre: "culture-news",
  title: "駅前の古い本屋",
  titleEn: "The old bookshop by the station",
  paragraphs: [
    [
      s("駅前|えきまえ に ある 古|ふる い 本屋|ほんや が 、 来月|らいげつ 閉店|へいてん する こと に なった 。", "The old bookshop in front of the station is going to close next month."),
      s("五十年|ごじゅうねん 以上|いじょう 続|つづ いた 店|みせ だ 。", "It has been open for more than fifty years."),
    ],
    [
      s("店主|てんしゅ の 田中|たなか さん に よる と 、 最近|さいきん は ネット で 本|ほん を 買|か う 人|ひと が 増|ふ え 、 客|きゃく が 減|へ って しまった そう だ 。", "According to the owner, Mr Tanaka, more people now buy books online, so customers have fallen away."),
      s("それでも 、 毎朝|まいあさ 店|みせ に 寄|よ る 常連|じょうれん の 客|きゃく も 少|すく なく ない 。", "Even so, quite a few regulars still drop in every morning."),
    ],
    [
      s("「 本|ほん は 中身|なかみ だけ で なく 、 出会|であ い も 大切|たいせつ だ 」 と 田中|たなか さん は 話|はな す 。", "\"With books, it isn't only what's inside: how you come across them matters too,\" says Mr Tanaka."),
      s("閉店|へいてん の 前|まえ に 、 店|みせ で は 小|ちい さな 読書会|どくしょかい を 開|ひら く 予定|よてい だ 。", "Before it closes, the shop plans to hold a small reading group."),
    ],
  ],
  choiceQuestions: [
    {
      kind: "main-idea",
      question: "この文章で一番伝えたいことは何ですか。",
      questionEn: "What does this passage mainly report?",
      options: [
        "古い本屋がもうすぐ閉まること",
        "ネットで本を買う方法",
        "田中さんの新しい店",
        "駅前の新しい読書会",
      ],
      answerIndex: 0,
      explanationEn: "The first sentence sets the topic: the old bookshop will close next month. The rest explains why and what happens before then.",
    },
    {
      kind: "detail",
      question: "客が減った理由は何ですか。",
      questionEn: "Why have customers fallen away?",
      options: [
        "店が駅から遠いから",
        "ネットで本を買う人が増えたから",
        "本の値段が上がったから",
        "店主が年を取ったから",
      ],
      answerIndex: 1,
      explanationEn: "「ネットで本を買う人が増え、客が減ってしまった」: people buying online is given as the cause.",
    },
    {
      kind: "nuance",
      question: "「常連の客も少なくない」とはどういう意味ですか。",
      questionEn: "What does 「常連の客も少なくない」 mean?",
      options: [
        "常連の客はほとんどいない",
        "常連の客がかなりいる",
        "常連の客は朝来ない",
        "常連の客が少し減った",
      ],
      answerIndex: 1,
      explanationEn: "少なくない is a double negative, \"not few\", so it means there are quite a lot of regulars.",
    },
  ],
  essayQuestions: [
    {
      prompt: "田中さんの「出会いも大切だ」という言葉は、どういう意味だと思いますか。",
      promptEn: "What do you think Mr Tanaka means by \"how you come across them matters too\"?",
      modelAnswer: "本屋では、探していなかった本に偶然出会えるので、それが大切だという意味だと思います。",
      keyPoints: ["Mentions finding books by chance in a shop", "Contrasts with buying online", "Gives an opinion (と思います)"],
    },
    {
      prompt: "あなたは本をネットで買いますか、それとも本屋で買いますか。理由も書いてください。",
      promptEn: "Do you buy books online or in a bookshop? Give your reason.",
      modelAnswer: "わたしはたいてい本屋で買います。実際に手に取って選べるからです。",
      keyPoints: ["States a preference", "Gives a reason with から or ので"],
    },
  ],
};

let counter = 0;

/** The closest ready-made passage for a level: N5/N4 get the easy one, N3 and up the harder one. */
export function samplePassage(level: JlptLevel): ReadingPassage {
  const base = level === "N5" || level === "N4" ? SAMPLE_N5 : SAMPLE_N3;
  counter += 1;
  return { ...base, id: `sample-${level}-${Date.now().toString(36)}-${counter}`, level, isDemo: true };
}
