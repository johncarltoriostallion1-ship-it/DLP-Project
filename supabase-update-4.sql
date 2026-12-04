-- =====================================================================
-- Digital License Pro — Update #4: product photos, order tracking,
-- policy pages, analytics (Meta Pixel / Google Analytics)
-- Paste ALL of this into Supabase → SQL Editor → New query → Run
-- =====================================================================

-- Product photos
alter table public.products add column if not exists image_url text not null default '';

-- Analytics IDs (set in the admin panel)
alter table public.settings add column if not exists meta_pixel_id text not null default '';
alter table public.settings add column if not exists ga4_id text not null default '';

-- Policy pages (editable in the admin panel; filled with starting drafts)
alter table public.settings add column if not exists policy_warranty text not null default '';
alter table public.settings add column if not exists policy_refund text not null default '';
alter table public.settings add column if not exists policy_delivery text not null default '';
alter table public.settings add column if not exists policy_privacy text not null default '';
alter table public.settings add column if not exists policy_terms text not null default '';
update public.settings set policy_warranty = 'Every product key we sell comes with activation support. If your key does not activate when you first install it, message us with your order number and a screenshot of the error. We will troubleshoot with you, and if it still can''t be activated, we will replace the key or refund you.

- Please report activation problems as soon as possible after receiving your key.
- The warranty covers the key we sent, used on the edition stated in your order.
- It does not cover keys used on a different edition, hardware changes that require reactivation, or software installed from unofficial sources.' where id = 1 and policy_warranty = '';
update public.settings set policy_refund = 'Product keys are digital and can''t be returned once sent, so payments are generally non-refundable after your key has been delivered and activated successfully.

We will refund you if:
- we can''t deliver the product you paid for, or
- your key fails to activate and we can''t fix or replace it.

Refunds are sent back through the payment method you used.' where id = 1 and policy_refund = '';
update public.settings set policy_delivery = 'Product keys are delivered digitally — by Messenger, text, WhatsApp or email — after your payment is confirmed.

- We process orders as soon as we''ve verified your payment, and we''ll message you if there is any delay.
- You can check your order status anytime on the Track Order page using your order number and mobile number.
- No physical item is shipped unless we agree on it in advance.' where id = 1 and policy_delivery = '';
update public.settings set policy_privacy = 'Digital License Pro collects only the details needed to process your order and support you: your name, mobile number, email, Messenger name, order details and payment receipt.

- We use these details to confirm your payment, deliver your product key and give activation support.
- We do not sell or share your information with third parties, except where needed to process your order or when required by law.
- Payment receipts are stored privately and can only be viewed by our staff.
- You can ask us to correct or delete your information at any time by messaging us.

We handle personal data in line with the Data Privacy Act of 2012 (Republic Act No. 10173).' where id = 1 and policy_privacy = '';
update public.settings set policy_terms = 'By placing an order on this website, you agree to the following:

- Prices are in Philippine pesos and may change without notice. The price shown when you place your order is the price you pay.
- Your order is confirmed once we verify your payment.
- Product keys are for the edition and number of devices stated on the product.
- Microsoft, Windows, Office and other product names are trademarks of their respective owners. Digital License Pro is an independent reseller and is not affiliated with these companies.
- For questions, contact us through the details on our Contact page.' where id = 1 and policy_terms = '';

-- Order tracking: customers look up their order with order number + the mobile number they used
create or replace function public.track_order(p_order_no text, p_phone text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare o record;
begin
  select order_no, status, total, items, payment_method, created_at, updated_at, (proof_path is not null) as has_proof
    into o from public.orders
   where order_no = upper(trim(p_order_no))
     and right(regexp_replace(phone,'\D','','g'),10) = right(regexp_replace(coalesce(p_phone,''),'\D','','g'),10)
     and length(regexp_replace(coalesce(p_phone,''),'\D','','g')) >= 10;
  if not found then return null; end if;
  return jsonb_build_object('order_no', o.order_no, 'status', o.status, 'total', o.total, 'items', o.items,
    'payment_method', o.payment_method, 'created_at', o.created_at, 'updated_at', o.updated_at, 'has_proof', o.has_proof);
end; $$;
revoke all on function public.track_order(text,text) from public;
grant execute on function public.track_order(text,text) to anon, authenticated;

select 'Update #4 complete ✓' as status,
  (select length(policy_terms) > 0 from public.settings where id = 1) as policies_ready;
