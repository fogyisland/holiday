import { z } from 'zod';

/**
 * 商务咨询线索的请求体。
 *
 * 约束的取舍：
 * - 邮箱用 `z.string().email()` 而不是更宽松的正则——邮箱写错就联系不上，
 *   宁可当场报错让人重填，也不要存下一条永远发不出去的线索。
 * - 留言限长 2000 字：长文多半是粘贴的附件内容，留着只会占库。
 * - 可选字段一律允许为空字符串/null，方便前端表单直接透传。
 */
export const leadInputSchema = z.object({
  name: z.string().trim().min(1, '请填写称呼').max(60, '称呼过长'),
  email: z.string().trim().email('邮箱格式不正确').max(120, '邮箱过长'),
  company: z.string().trim().max(120, '公司名称过长').optional().nullable(),
  phone: z.string().trim().max(40, '电话过长').optional().nullable(),
  companySize: z.string().trim().max(40, '团队规模取值过长').optional().nullable(),
  plan: z.string().trim().max(40, '套餐取值过长').optional().nullable(),
  message: z.string().trim().min(5, '请简单描述需求').max(2000, '留言过长'),
  /**
   * 蜜罐字段：正常用户看不见，填了就是机器人。
   *
   * 这里**不**用 `max(0)` 把它挡在校验层——那样机器人会收到 400，
   * 等于告诉它「换个字段再来」。让它通过校验，由路由层静默丢弃，
   * 机器人以为提交成功了。
   */
  website: z.string().max(500).optional().nullable(),
});

export type LeadInput = z.infer<typeof leadInputSchema>;
