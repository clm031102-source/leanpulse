/** Strength exercises the app knows by name. Anything else is kept under the name typed. */
export interface Lift {
  id: string;
  zh: string;
  en: string;
  aka: string[];
  group: '胸' | '背' | '腿' | '肩' | '手臂' | '核心';
  /** Share of body weight that is lifted along with any added weight */
  body?: number;
  /** Held for seconds, not counted in reps */
  timed?: true;
}

type Row = [id: string, zh: string, en: string, group: Lift['group'], aka: string, extra?: Partial<Pick<Lift, 'body' | 'timed'>>];

const ROWS: Row[] = [
  ['bench-press', '卧推', 'Bench Press', '胸', '杠铃卧推,平板卧推,平卧推,史密斯卧推,bench,benched,bp,barbell bench,bench pressed'],
  ['incline-bench-press', '上斜卧推', 'Incline Bench Press', '胸', '上斜杠铃卧推,史密斯上斜卧推,incline bench,incline press'],
  ['db-bench-press', '哑铃卧推', 'Dumbbell Bench Press', '胸', '平板哑铃卧推,db bench,dumbbell bench,dumbbell press,db press'],
  ['incline-db-press', '上斜哑铃卧推', 'Incline Dumbbell Press', '胸', '上斜哑铃,哑铃上斜卧推,上斜哑铃推胸,上斜哑铃推举,哑铃上斜推举,incline db press,incline dumbbell bench'],
  ['chest-press', '坐姿推胸', 'Chest Press Machine', '胸', '器械推胸,推胸机,推胸,悍马推胸,machine press,chest press'],
  ['chest-fly', '夹胸', 'Chest Fly', '胸', '飞鸟,哑铃飞鸟,绳索夹胸,龙门架夹胸,蝴蝶机夹胸,蝴蝶机,cable fly,pec deck,fly,flys,flyes'],
  ['dip', '双杠臂屈伸', 'Dip', '胸', '双杠,臂屈伸,负重双杠,负重臂屈伸,dips,weighted dips', { body: 1 }],
  ['push-up', '俯卧撑', 'Push-Up', '胸', '伏地挺身,跪姿俯卧撑,push up,pushup,push-ups,push ups,pushups', { body: 0.64 }],
  ['deadlift', '硬拉', 'Deadlift', '背', '传统硬拉,相扑硬拉,六角杠硬拉,deadlifts,deadlifted,dl,sumo deadlift,trap bar deadlift'],
  ['romanian-deadlift', '罗马尼亚硬拉', 'Romanian Deadlift', '腿', '罗硬,直腿硬拉,哑铃硬拉,哑铃罗马尼亚硬拉,rdl,rdls,stiff leg deadlift'],
  ['barbell-row', '杠铃划船', 'Barbell Row', '背', '俯身划船,俯身杠铃划船,bent over row,barbell rows,pendlay row'],
  ['db-row', '哑铃划船', 'Dumbbell Row', '背', '单臂哑铃划船,单臂划船,db row,dumbbell rows,one arm row'],
  ['t-bar-row', 'T杠划船', 'T-Bar Row', '背', 't杆划船,t bar row,tbar row'],
  ['seated-row', '坐姿划船', 'Seated Row', '背', '绳索划船,器械划船,划船机划船,cable row,cable rows,machine row'],
  ['lat-pulldown', '高位下拉', 'Lat Pulldown', '背', '下拉,背阔肌下拉,宽握下拉,窄握下拉,对握下拉,pulldown,pulldowns,lat pulldowns'],
  ['straight-arm-pulldown', '直臂下压', 'Straight-Arm Pulldown', '背', '直臂下拉,straight arm pulldown'],
  ['pull-up', '引体向上', 'Pull-Up', '背', '引体,负重引体向上,负重引体,正手引体,反手引体,辅助引体,pull up,pullup,pull-ups,pull ups,pullups,chin up,chin-up,chin ups,chin-ups,chinups', { body: 1 }],
  ['dead-hang', '悬垂', 'Dead Hang', '背', '单杠悬垂,悬吊,dead hangs', { timed: true }],
  ['back-extension', '山羊挺身', 'Back Extension', '背', '背伸展,罗马椅挺身,back extensions,hyperextension'],
  ['squat', '深蹲', 'Squat', '腿', '杠铃深蹲,史密斯深蹲,高杠深蹲,低杠深蹲,后蹲,squats,squatted,air squat,air squats,back squat,back squats'],
  ['front-squat', '前蹲', 'Front Squat', '腿', '颈前深蹲,front squats'],
  ['goblet-squat', '高脚杯深蹲', 'Goblet Squat', '腿', '哑铃深蹲,壶铃深蹲,goblet squats'],
  ['hack-squat', '哈克深蹲', 'Hack Squat', '腿', '哈克机深蹲,hack squats'],
  ['leg-press', '腿举', 'Leg Press', '腿', '倒蹬,腿推,蹬腿,leg presses'],
  ['split-squat', '保加利亚分腿蹲', 'Bulgarian Split Squat', '腿', '保加利亚蹲,保加利亚深蹲,分腿蹲,split squat,split squats,bulgarian split squats,bss'],
  ['lunge', '弓步蹲', 'Lunge', '腿', '箭步蹲,弓箭步,弓步,弓步走,lunges,walking lunges'],
  ['leg-curl', '腿弯举', 'Leg Curl', '腿', '俯卧腿弯举,坐姿腿弯举,勾腿,leg curls,hamstring curl'],
  ['leg-extension', '腿屈伸', 'Leg Extension', '腿', '坐姿腿屈伸,腿伸展,leg extensions'],
  ['hip-thrust', '臀推', 'Hip Thrust', '腿', '杠铃臀推,臀桥,器械臀推,hip thrusts,glute bridge'],
  ['hip-abduction', '髋外展', 'Hip Abduction', '腿', '坐姿髋外展,外展机,hip abductions'],
  ['calf-raise', '提踵', 'Calf Raise', '腿', '站姿提踵,坐姿提踵,小腿提踵,calf raises'],
  ['overhead-press', '杠铃推举', 'Overhead Press', '肩', '推举,站姿推举,实力推,军事推举,ohp,military press,shoulder press'],
  ['db-shoulder-press', '哑铃推举', 'Dumbbell Shoulder Press', '肩', '哑铃推肩,推肩,肩推,坐姿推肩,坐姿哑铃推举,器械推肩,阿诺德推举,db shoulder press,arnold press'],
  ['lateral-raise', '侧平举', 'Lateral Raise', '肩', '哑铃侧平举,绳索侧平举,lateral raises,side raise,side raises'],
  ['front-raise', '前平举', 'Front Raise', '肩', '哑铃前平举,front raises'],
  ['rear-delt-fly', '反向飞鸟', 'Rear Delt Fly', '肩', '俯身飞鸟,俯身侧平举,后束飞鸟,反向蝴蝶机,rear delt flys,reverse fly'],
  ['face-pull', '面拉', 'Face Pull', '肩', '绳索面拉,face pulls'],
  ['shrug', '耸肩', 'Shrug', '肩', '杠铃耸肩,哑铃耸肩,shrugs'],
  ['upright-row', '提拉', 'Upright Row', '肩', '直立划船,杠铃提拉,upright rows'],
  ['barbell-curl', '杠铃弯举', 'Barbell Curl', '手臂', '弯举,二头弯举,曲杆弯举,牧师凳弯举,绳索弯举,curl,curls,bicep curl,bicep curls,barbell curls'],
  ['db-curl', '哑铃弯举', 'Dumbbell Curl', '手臂', '哑铃二头弯举,上斜哑铃弯举,集中弯举,db curl,db curls,dumbbell curls'],
  ['hammer-curl', '锤式弯举', 'Hammer Curl', '手臂', '锤式,hammer curls'],
  ['triceps-pushdown', '三头下压', 'Triceps Pushdown', '手臂', '绳索下压,下压,绳索三头下压,pushdown,pushdowns,tricep pushdown,tricep pushdowns'],
  ['overhead-extension', '过头臂屈伸', 'Overhead Extension', '手臂', '颈后臂屈伸,哑铃颈后臂屈伸,绳索过头臂屈伸,overhead extensions,tricep extension'],
  ['skull-crusher', '仰卧臂屈伸', 'Skull Crusher', '手臂', '碎颅者,skull crushers,lying tricep extension'],
  ['close-grip-bench', '窄距卧推', 'Close-Grip Bench', '手臂', '窄握卧推,close grip bench press'],
  ['crunch', '卷腹', 'Crunch', '核心', '器械卷腹,绳索卷腹,反向卷腹,crunches,cable crunch'],
  ['sit-up', '仰卧起坐', 'Sit-Up', '核心', 'sit up,situps,sit-ups,sit ups'],
  ['leg-raise', '举腿', 'Leg Raise', '核心', '悬垂举腿,仰卧举腿,悬垂抬腿,仰卧抬腿,抬腿,leg raises,hanging leg raise,hanging leg raises'],
  ['ab-wheel', '健腹轮', 'Ab Wheel', '核心', '腹肌轮,ab wheel rollout'],
  ['russian-twist', '俄罗斯转体', 'Russian Twist', '核心', '俄罗斯挺身,russian twists'],
  ['plank', '平板支撑', 'Plank', '核心', '平板,侧平板支撑,planks,side plank', { timed: true }],
  ['burpee', '波比跳', 'Burpee', '核心', '波比,burpees'],
  ['kettlebell-swing', '壶铃摇摆', 'Kettlebell Swing', '腿', '壶铃甩摆,壶铃,kb swing,kb swings,kettlebell swings'],
];

export const LIFTS: Lift[] = ROWS.map(([id, zh, en, group, aka, extra]) => ({ id, zh, en, group, aka: aka.split(','), ...extra }));
