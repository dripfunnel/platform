-- AWS End User Messaging Notify as a fourth SMS provider, for one-time codes only: a partner's own and DripFunnel's, on
-- either route (THIRD-PARTY-ACCESS §2.8, §4; DATA-MODEL partner_credential, platform_credential). Additive: the previous
-- release reads no `notify` row and never writes one.
alter table partner_credential drop constraint partner_credential_kind_provider;
alter table partner_credential add constraint partner_credential_kind_provider check (
  (kind, provider) in (('ai', 'anthropic'), ('ai', 'openai'), ('sms', 'msg91'), ('sms', 'twilio'), ('sms', 'sns'), ('sms', 'notify'), ('whatsapp', 'meta'), ('maps', 'google'), ('billing', 'razorpay'))
);
alter table platform_credential drop constraint platform_credential_kind_provider;
alter table platform_credential add constraint platform_credential_kind_provider check (
  (kind, provider) in (('sms', 'msg91'), ('sms', 'twilio'), ('sms', 'sns'), ('sms', 'notify'), ('whatsapp', 'meta'), ('maps', 'google'))
);

alter table partner drop constraint partner_sms_route_india_check;
alter table partner add constraint partner_sms_route_india_check check (sms_route_india in ('msg91', 'sns', 'notify', 'dripfunnel'));
alter table partner drop constraint partner_sms_route_rest_check;
alter table partner add constraint partner_sms_route_rest_check check (sms_route_rest in ('twilio', 'sns', 'notify', 'dripfunnel'));

alter table platform_messaging drop constraint platform_messaging_sms_route_india_check;
alter table platform_messaging add constraint platform_messaging_sms_route_india_check check (sms_route_india in ('msg91', 'sns', 'notify'));
alter table platform_messaging drop constraint platform_messaging_sms_route_rest_check;
alter table platform_messaging add constraint platform_messaging_sms_route_rest_check check (sms_route_rest in ('twilio', 'sns', 'notify'));
