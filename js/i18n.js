// 中文 / English
import { lsGet, lsSet, parseYmd, cnNum, cnDayOfMonth, cnYear } from './util.js';

const WEEK_ZH = '日一二三四五六';
const WEEK_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const STR = {
  zh: {
    title: '田记 · 四象限日记',
    side_aria: '侧栏导航', side_open: '打开侧栏', side_close: '收起侧栏', side_write: '写日记', side_today: '今天', side_voice: '说一说', side_streak: '连续天数', side_set: '设置', side_sync: '登录同步', side_listen: '混着听', side_allset: '全部设置',
    tab_today: '今日', tab_review: '回顾',
    lang_btn: 'EN', lang_aria: 'Switch to English',
    boot: '正在翻开日记本…', boot_retry: '云端暂时没有回应，正在重试…',
    streak_aria: v => `连续 ${v.n} 日，${v.done ? '今天已盖章' : '今天还没盖章'}。打开回顾`,
    unit_day: '日',
    undo: '撤销',
    sealed_toast: v => `盖章了 · 连续 ${v.n} 日`,
    sealed_past: '补上了，这一天也盖了章',
    memory_warn: '这里存不了东西，写的内容刷新后会消失。',
    sync_broken: '和云端的连接断了，刷新页面可以重连。',
    save_quota: '空间满了，这一天没存上。可以先删掉一些照片。',
    save_fail: '刚才那一下没存上，网络恢复后再改一个字就会重存。',
    readonly: '你现在只能看，不能写。请主人把你设成可以编辑，或者用公开版。',
    photo_fail: '照片没存上，再试一次？',
    photo_deleted: '照片删掉了', tl_deleted: '删掉了一条时间轴', note_deleted: '撕掉了一张碎碎念',
    cele_h: v => `连续 ${v.n} 日`, cele_p: v => `收下一枚新印：「${v.name}」`, cele_btn: '收下',
    prev_day: '前一天', next_day: '后一天', pick_date: '换一天', today_word: '今天',
    mood: '天气', mood_aria: '今天的天气',
    prog: v => `还差 ${v.n} 格`,
    nudge_streak: v => `夜深了，还差${v.miss}。盖完章，就是连续 ${v.n} 日。`,
    nudge_new: v => `夜深了，还差${v.miss}。写完四格，盖下今天这一枚。`,
    q_prev: '上一格', q_next: '下一格',
    add_photo: v => `给${v.name}加一张照片`, photo_busy: '照片冲洗中', view_photo: v => `看${v.name}的大图`, del_photo: v => `删掉${v.name}的照片`,
    photo_alt: v => `${v.name}的照片`, photo_close: '点一下关上',
    tl_empty: '这一天是怎么过的？从起床开始记吧。', tl_time: '时间', tl_what: '做了什么', tl_del: '删掉这一条',
    tl_new_time: '新一条的时间', tl_ph: '刚刚做了什么？', tl_add: '记下',
    notes_ph: '想到什么写什么。这里只有你。', notes_hint: 'Ctrl / ⌘ + Enter 也能贴上', notes_add: '贴上', note_del: '撕掉这张', note_aria: '碎碎念',
    g_lead: '今天，我感谢——', g_ph: ['一顿好吃的饭', '一个人', '一件小事', '', ''], g_more: '再写一件',
    g_foot: '写一件也算。写下来，就会多留意一点。', g_aria: v => `第${'一二三四五'[v.i]}件感谢的事`, g_num: '一二三四五',
    voice_btn: '说一说', voice_aria: '用说的写日记',
    // 回顾
    msg_done: '今天的章已经盖好了，明天见。', msg_keep: v => `今天还没盖章。写完四格，就是连续 ${v.n} 日。`,
    msg_restart: '断了也没关系，今天重新开始。', msg_first: '写满今天的四格，盖下第一枚章。',
    hero_lbl: '连续', stat_total: '篇盖了章', stat_best: '日最长连续', stat_cards: '张留白卡',
    next_more: v => `再连续 ${v.n} 日，收下「${v.name}」`, next_need: v => `连续 ${v.n} 日，收下「${v.name}」`, all_done: '印谱已经集齐了。',
    cal: '月历', m_prev: '上个月', m_next: '下个月',
    lg_sealed: '盖了章', lg_part: '写了一些', lg_cover: '用了留白卡',
    rule: v => `每连续 7 日得一张留白卡，最多存 ${v.max} 张。漏写一天会自动用掉一张，连续不会断。`,
    yinpu: '印谱', yinpu_sub: '连续写下去，就会收到这些印。', yp_got: v => `连续 ${v.n} 日 · 已收下`, yp_lock: v => `连续 ${v.n} 日解锁`,
    byquad: '按格回顾', range_aria: '时间范围', r7: '近 7 天', rmonth: '本月', rall: '全部',
    r_meals_empty: '这段时间还没记三餐。', r_tl_empty: '这段时间还没有时间轴。', r_notes_empty: '这段时间没有碎碎念。', r_g_empty: '这段时间还没写感恩。',
    r_g_sum: v => `这段时间，你感谢了 <b>${v.n}</b> 件事。`,
    jar: '感恩罐', jar_sub: '从以前写过的感恩里，随手抽一张。', jar_btn: '抽一张', jar_empty: '罐子还是空的。先去写一件感恩吧。',
    settings: '设置与备份',
    lang_row: '语言', lang_desc: '界面用中文还是英文。日记内容不会变。',
    remind: '晚间提醒', remind_desc: '到了这个时间还没盖章，打开田记时顶上会提醒你还差哪几格。', remind_off: '不提醒',
    remind_set: v => `每晚 ${v.h} 之后提醒`, remind_off_t: '晚间提醒关了',
    cal_remind: '手机日历提醒', cal_remind_desc: '在你的日历建一个每天这个时间的提醒。不需要 Claude，换成 GitHub 版也照样响。',
    cal_google: '加到 Google 日历', cal_ics: '下载 .ics', cal_title: '写田记 · 盖今天的章', cal_details: '三餐、时间轴、碎碎念、感恩，写完四格盖一枚章。',
    backup: '备份', backup_desc: '导出一个 JSON 文件，照片也在里面。换设备或换网址时导入就能接着写。',
    export: '导出', import: '导入', exporting: '打包中…', export_ok: '备份好了', export_no: '没有保存',
    export_host: '这个 app 里存不了文件，用浏览器或电脑打开再导出。', export_rate: '稍等一下再点。', export_fail: '导出没成功，再试一次？',
    import_ok: v => `导入了 ${v.n} 天`, import_none: '没有需要更新的日子', import_bad: '这不是田记的备份文件', import_fail: '导入没成功',
    where: '日记存在哪里',
    where_cloud: '存在你自己的 Claude 账号里。手机和电脑打开同一个链接，看到的是同一本。别人打开同一个链接，看到的是他们自己的那本。',
    where_local: '存在这台设备的浏览器里，只有这台设备看得到。换设备前记得先导出备份。',
    where_memory: '这个环境没有存储空间，刷新后会消失，请先导出。',
    ver: v => `田记 · 四象限日记 v2 · 共写了 ${v.n} 天`,
    // 语音
    v_title: '说说今天', v_sub: '中文、English、Melayu 都可以。说你吃了什么、做了什么、在想什么、感谢什么，我帮你分进四格；也可以指定放进哪一格、哪一行。',
    v_start: '开始说', v_stop: '停下', v_listening: '在听…', v_starting: '准备中…', v_idle: '点一下开始说',
    v_ph: '也可以直接打字，或者用键盘上的麦克风说。', v_kb_hint: '这里不能直接录音，用手机键盘上的麦克风说，效果一样。',
    v_sort: '帮我分好', v_sorting: '正在整理…', v_cancel: '取消', v_stop_sort: '停下',
    v_result: '整理好了，勾掉不要的', v_apply: v => `放进去（${v.n} 条）`, v_back: '回去改',
    v_keep_raw: '原话也存成一条碎碎念', v_nothing: '没听出可以放进四格的内容，多说一点试试？',
    v_done: v => `放进去了 ${v.n} 条`, v_simple: '这里没有接 AI，用的是关键词分法，可能不准，记得看一下。',
    v_ai_fail: '整理没成功，改用关键词分法了，看一下对不对。', v_ai_denied: '没允许用 Claude 整理，改用关键词分法了。',
    v_ai_limit: '这会儿用量到上限了，改用关键词分法。', v_mic_denied: '麦克风没被允许，可以用打字或键盘麦克风。',
    v_mic_busy: '录音暂时用不了，等一下再试。', v_mic_fail: '录音断了，可以再点一次。', v_empty: '先说几句或写几句吧。',
    v_mood: '天气', v_raw_note: '原话',
    sound_on: '关掉音效', sound_off: '打开音效', sound_on_t: '音效开了', sound_off_t: '音效关了',
    qmic: v => `用说的写「${v.name}」`,
    v_lang: '听', v_lang_unavail: '这里的听写不支持这个语言，换一个试试。',
    v_target: '放到', v_auto: '帮我分', v_new_tl: '新的一条', v_new_note: '新的一张', v_put: '放进去',
    v_put_done: v => `放进了「${v.where}」`, v_res_hint: '整理好了。字可以改，放的位置可以换，不要的就勾掉。',
    v_dest: '放到哪一格', v_line: v => `第${'一二三四五'[v.i]}行`,
    v_mixed: '中文、English、Melayu 混着说都行', v_onelang: '浏览器自带的听写一次只听得懂一种语言，也不太准。', v_onelang_go: '开启混着听',
    v_writing: '正在写成文字…', v_retry: '再试一次（刚才的录音还在）', v_silent: '没听到声音，靠近麦克风再说一次。',
    v_g_limit: '免费额度暂时用完了，录音还在，等一下按「再试一次」。', v_g_fail: '没写成功，录音还在，按「再试一次」。',
    g_row: '混着听', g_on: '已开启', g_desc: '一句话里混着中文、English、Melayu 也听得懂，也会帮你分进四格。需要你自己的 Google Gemini key，免费，不用绑卡；别在 Google 那边开通付费就不会收钱。', g_get: '去拿 key',
    g_priv: '录音和最近写过的一些内容（用来写对人名）会发给 Google。用免费额度时，Google 可以拿内容改进产品；付费的不会。key 只存在这台设备。',
    gk_ph: 'Gemini API key', g_bad: 'Gemini key 不对，检查一下有没有复制完整。', g_saved: '开好了，去「说一说」试试看。', g_saved_unknown: '存好了，但现在没法确认 key 能不能用，去「说一说」试试看。',
    ai_row: '用 Claude 整理（要付费，可以不管）', ai_desc: '在 Claude 里打开田记时，"说一说"会自动用 Claude 整理。这个网址里没有 Claude，可以填你自己的 Anthropic API key，让它用 Claude 来分。key 只存在这台设备，只会发给 Anthropic，用量算在你的 API 账户。',
    ai_ph: 'sk-ant-…', ai_save: '保存', ai_clear: '清除', ai_saved: '保存好了，下次"说一说"会用 Claude 整理。', ai_cleared: '已清除', ai_on: '已接上 Claude',
    ai_bad_key: 'API key 不对，去设置里检查一下。',
    acct: '登录同步', acct_desc: '用邮箱登录，手机和电脑写的日记会合在一起。每个人只看得到自己的。',
    acct_email_ph: '你的邮箱', acct_send: '发登录链接', acct_sending: '发送中…',
    acct_sent: v => `登录链接发到 ${v.email} 了。在这台设备打开邮件点链接；如果邮件里有 6 位数字，也可以填在下面。`,
    acct_code_ph: '6 位数字', acct_verify: '登录', acct_bad_code: '数字不对或过期了，再发一次。', acct_err: '发不出去，等一下再试。',
    acct_bad_email: '邮箱格式不对。', acct_in: v => `已登录：${v.email}`,
    acct_in_desc: '这台设备写的会自动和你其他设备同步。没网时先存在这里，有网再补传。',
    acct_out: '退出登录', acct_out_t: '已退出。这台设备上的日记还在。', sync_now: '现在同步',
    sync_ok: '已同步', sync_syncing: '同步中…', sync_offline: '没网，先存在这台设备，有网自动补传', sync_setup: '登录好了，但数据库还没设置：去 Supabase 的 SQL Editor 跑一次 setup.sql，再按「现在同步」。', sync_error: '同步没成功，日记先存在这台设备。按「现在同步」再试。',
    where_sync: '存在你登录的账号里，手机和电脑会合在一起；这台设备也留一份，没网也能写。',
    where_local_login: '现在只存在这台设备。登录后，手机和电脑会同步。',
    sync_bar: '现在只存在这台设备', sync_bar_go: '登录同步', sync_bar_x: '不再提示',
    sound_row: '音效', sound_desc: '盖章、添加、撕纸时的小声音。右上角的喇叭也能一键开关。',
  },
  en: {
    title: 'Tianji · Four-Square Journal',
    side_aria: 'Sidebar', side_open: 'Open sidebar', side_close: 'Close sidebar', side_write: 'Write', side_today: 'Today', side_voice: 'Speak', side_streak: 'Streak', side_set: 'Settings', side_sync: 'Sync', side_listen: 'Mixed listening', side_allset: 'All settings',
    tab_today: 'Today', tab_review: 'Review',
    lang_btn: '中', lang_aria: '切换到中文',
    boot: 'Opening your journal…', boot_retry: 'The cloud isn’t answering yet. Retrying…',
    streak_aria: v => `${v.n}-day streak, ${v.done ? 'sealed today' : 'not sealed yet today'}. Open review`,
    unit_day: 'd',
    undo: 'Undo',
    sealed_toast: v => `Sealed · ${v.n}-day streak`,
    sealed_past: 'Filled in. That day is sealed too.',
    memory_warn: 'Nothing can be saved here. Refreshing will lose what you write.',
    sync_broken: 'Lost the connection to the cloud. Refresh to reconnect.',
    save_quota: 'Storage is full, so this day wasn’t saved. Try deleting a few photos.',
    save_fail: 'That change didn’t save. Edit anything once you’re back online and it will save again.',
    readonly: 'You can read this journal but not write in it. Ask the owner for edit access, or use the public version.',
    photo_fail: 'The photo didn’t save. Try again?',
    photo_deleted: 'Photo removed', tl_deleted: 'Removed a timeline entry', note_deleted: 'Tore off a murmur',
    cele_h: v => `${v.n} days in a row`, cele_p: v => `A new seal for you: “${v.name}”`, cele_btn: 'Keep it',
    prev_day: 'Previous day', next_day: 'Next day', pick_date: 'Pick a date', today_word: 'Today',
    mood: 'Weather', mood_aria: 'Today’s weather',
    prog: v => `${v.n} to go`,
    nudge_streak: v => `It’s getting late. Still missing ${v.miss}. Seal today for a ${v.n}-day streak.`,
    nudge_new: v => `It’s getting late. Still missing ${v.miss}. Fill all four squares to seal today.`,
    q_prev: 'Previous square', q_next: 'Next square',
    add_photo: v => `Add a photo to ${v.name.toLowerCase()}`, photo_busy: 'Developing photo', view_photo: v => `View the ${v.name.toLowerCase()} photo`, del_photo: v => `Remove the ${v.name.toLowerCase()} photo`,
    photo_alt: v => `${v.name} photo`, photo_close: 'tap to close',
    tl_empty: 'How did the day go? Start from when you woke up.', tl_time: 'Time', tl_what: 'What you did', tl_del: 'Remove this entry',
    tl_new_time: 'Time for the new entry', tl_ph: 'What did you just do?', tl_add: 'Add',
    notes_ph: 'Write whatever’s on your mind. It’s just you here.', notes_hint: 'Ctrl / ⌘ + Enter to pin', notes_add: 'Pin', note_del: 'Tear this off', note_aria: 'Murmur',
    g_lead: 'Today, I’m grateful for…', g_ph: ['a good meal', 'someone', 'a small thing', '', ''], g_more: 'One more',
    g_foot: 'Even one counts. Writing it down helps you notice more.', g_aria: v => `Grateful thing ${v.i + 1}`, g_num: '12345',
    voice_btn: 'Speak', voice_aria: 'Journal by speaking',
    msg_done: 'Today’s seal is done. See you tomorrow.', msg_keep: v => `Not sealed yet. Fill all four squares for a ${v.n}-day streak.`,
    msg_restart: 'A break is fine. Start again today.', msg_first: 'Fill today’s four squares to stamp your first seal.',
    hero_lbl: 'Streak', stat_total: 'sealed days', stat_best: 'best streak', stat_cards: 'rest cards',
    next_more: v => `${v.n} more days for “${v.name}”`, next_need: v => `${v.n} days in a row for “${v.name}”`, all_done: 'You’ve collected every seal.',
    cal: 'Calendar', m_prev: 'Previous month', m_next: 'Next month',
    lg_sealed: 'Sealed', lg_part: 'Partly written', lg_cover: 'Rest card used',
    rule: v => `Every 7 days in a row earns a rest card (up to ${v.max}). If you miss a day, one is used automatically and your streak survives.`,
    yinpu: 'Seal collection', yinpu_sub: 'Keep writing and these seals are yours.', yp_got: v => `${v.n} days · collected`, yp_lock: v => `Unlocks at ${v.n} days`,
    byquad: 'By square', range_aria: 'Range', r7: '7 days', rmonth: 'This month', rall: 'All',
    r_meals_empty: 'No meals logged in this range.', r_tl_empty: 'No timeline in this range.', r_notes_empty: 'No murmurs in this range.', r_g_empty: 'No gratitude in this range.',
    r_g_sum: v => `In this range, you were grateful for <b>${v.n}</b> things.`,
    jar: 'Gratitude jar', jar_sub: 'Draw one thing you were grateful for, from any day.', jar_btn: 'Draw one', jar_empty: 'The jar is empty. Write something you’re grateful for first.',
    settings: 'Settings & backup',
    lang_row: 'Language', lang_desc: 'Chinese or English for the app itself. Your entries stay as written.',
    remind: 'Evening reminder', remind_desc: 'If today isn’t sealed by this time, Tianji shows which squares are left when you open it.', remind_off: 'Off',
    remind_set: v => `Reminding after ${v.h} each night`, remind_off_t: 'Evening reminder off',
    cal_remind: 'Calendar reminder', cal_remind_desc: 'Adds a daily reminder at this time to your calendar. It doesn’t need Claude, so it also works with the GitHub version.',
    cal_google: 'Add to Google Calendar', cal_ics: 'Download .ics', cal_title: 'Write Tianji · seal today', cal_details: 'Meals, timeline, murmurs, gratitude. Fill all four to stamp today’s seal.',
    backup: 'Backup', backup_desc: 'Exports one JSON file, photos included. Import it on a new device or address to carry on.',
    export: 'Export', import: 'Import', exporting: 'Packing…', export_ok: 'Backup saved', export_no: 'Not saved',
    export_host: 'This app can’t save files. Open it in a browser or on a computer to export.', export_rate: 'Wait a moment and try again.', export_fail: 'Export failed. Try again?',
    import_ok: v => `Imported ${v.n} days`, import_none: 'Nothing new to import', import_bad: 'That isn’t a Tianji backup file', import_fail: 'Import failed',
    where: 'Where your journal lives',
    where_cloud: 'In your own Claude account. Open the same link on your phone and computer and it’s the same journal. Anyone else who opens the link gets their own.',
    where_local: 'In this device’s browser only. Export a backup before switching devices.',
    where_memory: 'This place has no storage. Everything disappears on refresh, so export first.',
    ver: v => `Tianji · Four-Square Journal v2 · ${v.n} days written`,
    v_title: 'Tell me about today', v_sub: 'Chinese, English or Malay. Say what you ate, what you did, what’s on your mind and what you’re grateful for, and I’ll sort it into the four squares. Or pick exactly which square and line it goes to.',
    v_start: 'Start', v_stop: 'Stop', v_listening: 'Listening…', v_starting: 'Getting ready…', v_idle: 'Tap to start talking',
    v_ph: 'You can also type here, or use your keyboard’s mic.', v_kb_hint: 'Recording isn’t available here. Use the mic on your phone’s keyboard instead. It works the same.',
    v_sort: 'Sort it for me', v_sorting: 'Sorting…', v_cancel: 'Cancel', v_stop_sort: 'Stop',
    v_result: 'Here’s what I found. Untick anything you don’t want.', v_apply: v => `Add ${v.n} item${v.n === 1 ? '' : 's'}`, v_back: 'Edit text',
    v_keep_raw: 'Also keep what I said as a murmur', v_nothing: 'I couldn’t find anything for the four squares. Try saying a bit more?',
    v_done: v => `Added ${v.n} item${v.n === 1 ? '' : 's'}`, v_simple: 'No AI is connected here, so this uses keyword matching. Check it over.',
    v_ai_fail: 'Sorting failed, so I used keyword matching. Check it over.', v_ai_denied: 'Claude wasn’t allowed, so I used keyword matching.',
    v_ai_limit: 'Usage limit reached for now, so I used keyword matching.', v_mic_denied: 'Microphone not allowed. You can type or use your keyboard’s mic.',
    v_mic_busy: 'Recording is busy. Try again in a moment.', v_mic_fail: 'Recording stopped. Tap again to continue.', v_empty: 'Say or write a few words first.',
    v_mood: 'Weather', v_raw_note: 'What I said',
    sound_on: 'Turn sound off', sound_off: 'Turn sound on', sound_on_t: 'Sound on', sound_off_t: 'Sound off',
    qmic: v => `Speak into ${v.name}`,
    v_lang: 'Hear', v_lang_unavail: 'Dictation here doesn’t support that language. Try another.',
    v_target: 'Put in', v_auto: 'Sort for me', v_new_tl: 'New entry', v_new_note: 'New slip', v_put: 'Add it',
    v_put_done: v => `Added to ${v.where}`, v_res_hint: 'Here’s what I found. Edit the words, change where each goes, or untick what you don’t want.',
    v_dest: 'Where this goes', v_line: v => `Line ${v.i + 1}`,
    v_mixed: 'Mix 中文, English and Melayu freely', v_onelang: 'Your browser’s dictation only understands one language at a time, and not very well.', v_onelang_go: 'Turn on mixed listening',
    v_writing: 'Writing it down…', v_retry: 'Try again (your recording is still here)', v_silent: 'I didn’t hear anything. Move closer and try again.',
    v_g_limit: 'The free quota is used up for now. Your recording is still here, so try again in a bit.', v_g_fail: 'That didn’t work. Your recording is still here, so tap Try again.',
    g_row: 'Mixed listening', g_on: 'On', g_desc: 'Understands Chinese, English and Malay in the same sentence, and sorts it into the four squares. Needs your own Google Gemini key. It’s free with no card, as long as you don’t turn on billing at Google.', g_get: 'Get a key',
    g_priv: 'Recordings, plus some of your recent entries (to spell names right), go to Google. On the free quota Google may use them to improve its products; on paid it doesn’t. The key stays on this device.',
    gk_ph: 'Gemini API key', g_bad: 'That Gemini key doesn’t work. Check you copied all of it.', g_saved: 'It’s on. Try Speak.', g_saved_unknown: 'Saved, but I couldn’t check the key just now. Try Speak.',
    ai_row: 'Sort with Claude (paid, skip it if you like)', ai_desc: 'Opened inside Claude, Speak sorts with Claude automatically. This address has no Claude, so you can add your own Anthropic API key to sort with Claude here. The key stays on this device, is only sent to Anthropic, and usage goes to your API account.',
    ai_ph: 'sk-ant-…', ai_save: 'Save', ai_clear: 'Remove', ai_saved: 'Saved. Speak will sort with Claude next time.', ai_cleared: 'Removed', ai_on: 'Claude connected',
    ai_bad_key: 'The API key was rejected. Check it in Settings.',
    acct: 'Sign in to sync', acct_desc: 'Sign in with email and your phone and computer share one journal. Everyone only sees their own.',
    acct_email_ph: 'Your email', acct_send: 'Send sign-in link', acct_sending: 'Sending…',
    acct_sent: v => `A sign-in link is on its way to ${v.email}. Open it on this device, or type the 6-digit code from the email below if it has one.`,
    acct_code_ph: '6-digit code', acct_verify: 'Sign in', acct_bad_code: 'That code is wrong or expired. Send a new one.', acct_err: 'Couldn’t send it. Try again in a moment.',
    acct_bad_email: 'That email doesn’t look right.', acct_in: v => `Signed in: ${v.email}`,
    acct_in_desc: 'What you write here syncs with your other devices. Offline, it waits on this device and uploads when you’re back.',
    acct_out: 'Sign out', acct_out_t: 'Signed out. Your entries on this device are still here.', sync_now: 'Sync now',
    sync_ok: 'Synced', sync_syncing: 'Syncing…', sync_offline: 'Offline. Saved on this device and will upload later.', sync_setup: 'Signed in, but the database isn’t set up yet. Run setup.sql in Supabase’s SQL Editor, then press Sync now.', sync_error: 'Sync didn’t work. Your entries are safe on this device. Press Sync now to retry.',
    where_sync: 'In your signed-in account, shared between your phone and computer, with a copy on this device so you can write offline.',
    where_local_login: 'Only on this device right now. Sign in to sync your phone and computer.',
    sync_bar: 'Saved on this device only', sync_bar_go: 'Sign in to sync', sync_bar_x: 'Don’t show again',
    sound_row: 'Sound effects', sound_desc: 'Soft sounds when you stamp, add or tear something off. The speaker at the top toggles it in one tap.',
  },
};

const QN = {
  zh: { meals: ['三餐', 'Meals'], timeline: ['时间轴', 'Timeline'], notes: ['碎碎念', 'Murmurs'], gratitude: ['感恩', 'Gratitude'] },
  en: { meals: ['Meals', '三餐'], timeline: ['Timeline', '时间轴'], notes: ['Murmurs', '碎碎念'], gratitude: ['Gratitude', '感恩'] },
};
const MEALN = {
  zh: { breakfast: ['早餐', '豆浆、包子，还是又没吃？'], lunch: ['午餐', '中午吃了什么？'], dinner: ['晚餐', '晚上呢？'], snack: ['零食饮料', '奶茶、咖啡、水果都算'] },
  en: { breakfast: ['Breakfast', 'Toast, congee, or skipped again?'], lunch: ['Lunch', 'What was lunch?'], dinner: ['Dinner', 'And dinner?'], snack: ['Snacks', 'Bubble tea, coffee, fruit all count'] },
};
const MOOD_EN = { '晴': 'Sunny', '多云': 'Cloudy', '阴': 'Overcast', '雨': 'Rainy', '雷雨': 'Stormy', '热': 'Hot', '霾': 'Hazy', '雪': 'Snowy', '雾': 'Foggy', '彩虹': 'Rainbow' };
const MS_EN = { 始于足下: 'A Journey Begins', 七日之恒: 'Seven Days Steady', 半月有成: 'Half a Moon', 习以为常: 'Second Nature', 一月如约: 'A Month Kept', 两月不辍: 'Two Months Unbroken', 百日之功: 'A Hundred Days', 二百日记: 'Two Hundred Days', 岁岁年年: 'Year After Year' };

let lang = lsGet('tianji.lang', null) || 'zh';
export const getLang = () => lang;
export function setLang(l) {
  lang = l === 'en' ? 'en' : 'zh';
  lsSet('tianji.lang', lang);
  applyDocLang();
}
export function applyDocLang() {
  document.documentElement.lang = lang === 'zh' ? 'zh-Hans' : 'en';
  document.title = t('title');
}
export function t(key, v = {}) {
  const s = STR[lang][key] ?? STR.zh[key] ?? key;
  return typeof s === 'function' ? s(v) : s;
}
export const qName = q => QN[lang][q][0];
export const qSub = q => QN[lang][q][1];
export const mealName = k => MEALN[lang][k][0];
export const mealPh = k => MEALN[lang][k][1];
export const moodName = m => lang === 'en' ? (MOOD_EN[m] || m) : m;
export const msName = text => lang === 'en' ? (MS_EN[text] || text) : text;

export function dayTitle(s) {
  const d = parseYmd(s);
  return lang === 'en' ? `${MONTH_EN[d.getMonth()]} ${d.getDate()}` : `${cnNum(d.getMonth() + 1)}月${cnDayOfMonth(d.getDate())}日`;
}
export function daySub(s, isToday) {
  const d = parseYmd(s);
  return lang === 'en'
    ? `${WEEK_EN[d.getDay()]} · ${d.getFullYear()}${isToday ? ' · Today' : ''}`
    : `${cnYear(d.getFullYear())} · 星期${WEEK_ZH[d.getDay()]}${isToday ? ' · 今天' : ''}`;
}
export function longDate(s) {
  const d = parseYmd(s);
  return lang === 'en'
    ? `${WEEK_EN[d.getDay()].slice(0, 3)}, ${MONTH_EN[d.getMonth()].slice(0, 3)} ${d.getDate()}, ${d.getFullYear()}`
    : `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 · 星期${WEEK_ZH[d.getDay()]}`;
}
export function shortDate(s) {
  const d = parseYmd(s);
  return lang === 'en' ? `${MONTH_EN[d.getMonth()].slice(0, 3)} ${d.getDate()}` : `${d.getMonth() + 1}月${d.getDate()}日`;
}
export const monthLabel = (y, m) => lang === 'en' ? `${MONTH_EN[m - 1]} ${y}` : `${y} 年 ${m} 月`;
export const weekHeads = () => lang === 'en' ? ['M', 'T', 'W', 'T', 'F', 'S', 'S'] : '一二三四五六日'.split('');
export const calAria = (s, state) => `${shortDate(s)}${state ? (lang === 'en' ? ', ' : '，') + state : ''}`;
export const listJoin = arr => lang === 'en' ? arr.join(', ') : arr.join('');
