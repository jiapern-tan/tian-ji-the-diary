// 同步服务器（Supabase）。
// 把 Supabase 项目的 Project URL 和 anon public key（或 publishable key）填进来，
// GitHub 版就能用邮箱登录、手机电脑同步。两个都空着的话，日记只存在各自的设备上。
// 这两个值本来就是公开的；每个人只能读写自己的日记，靠的是数据库里的权限规则（见 supabase/setup.sql）。
export const SUPABASE_URL = 'https://odulqikelzudsxavzvvk.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_Np686k6dKtFpoGSm4gUU6Q_y8qtSaZF';
