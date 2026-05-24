import type { SubscriptionStatus } from '@prisma/client';
import { prisma } from '../../database/prisma.js';
import { ApiError } from '../../utils/ApiError.js';
import { getStripe, isStripeEnabled } from '../../lib/stripe.js';
import type { CreateCheckoutDto, CreatePortalDto } from './billing.schemas.js';

function requireStripe() {
  if (!isStripeEnabled()) {
    throw ApiError.badRequest('Billing is not configured on this server');
  }
  return getStripe();
}

/** Map Stripe subscription status to our enum. */
function mapStripeStatus(status: string): SubscriptionStatus {
  const map: Record<string, SubscriptionStatus> = {
    active: 'ACTIVE',
    trialing: 'TRIALING',
    past_due: 'PAST_DUE',
    canceled: 'CANCELED',
    incomplete: 'INCOMPLETE',
    incomplete_expired: 'CANCELED',
    unpaid: 'PAST_DUE',
  };
  return map[status] ?? 'FREE';
}

export const billingService = {
  async getOrCreateCustomer(userId: string): Promise<string> {
    const stripe = requireStripe();

    const existing = await prisma.subscription.findUnique({
      where: { userId },
      select: { stripeCustomerId: true },
    });
    if (existing) return existing.stripeCustomerId;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, fullName: true },
    });
    if (!user) throw ApiError.notFound('User not found');

    const customer = await stripe.customers.create({
      email: user.email,
      name: user.fullName ?? undefined,
      metadata: { userId },
    });

    await prisma.subscription.create({
      data: {
        userId,
        stripeCustomerId: customer.id,
        status: 'FREE',
      },
    });

    return customer.id;
  },

  async getSubscription(userId: string) {
    const sub = await prisma.subscription.findUnique({ where: { userId } });
    return sub ?? { status: 'FREE' as SubscriptionStatus, userId };
  },

  async createCheckoutSession(userId: string, dto: CreateCheckoutDto) {
    const stripe = requireStripe();
    const customerId = await this.getOrCreateCustomer(userId);

    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: 'subscription',
      line_items: [{ price: dto.priceId, quantity: 1 }],
      success_url: dto.successUrl,
      cancel_url: dto.cancelUrl,
      metadata: { userId },
      subscription_data: { metadata: { userId } },
    });

    return { url: session.url };
  },

  async createPortalSession(userId: string, dto: CreatePortalDto) {
    const stripe = requireStripe();
    const customerId = await this.getOrCreateCustomer(userId);

    const session = await stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: dto.returnUrl,
    });

    return { url: session.url };
  },

  async handleWebhook(rawBody: Buffer, signature: string, webhookSecret: string) {
    const stripe = requireStripe();

    let event;
    try {
      event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
    } catch {
      throw ApiError.badRequest('Invalid webhook signature');
    }

    switch (event.type) {
      case 'customer.subscription.created':
      case 'customer.subscription.updated': {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const sub = event.data.object as any;
        const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer.id;
        const item = sub.items?.data?.[0];

        await prisma.subscription.updateMany({
          where: { stripeCustomerId: customerId },
          data: {
            stripeSubscriptionId: sub.id,
            stripePriceId: item?.price.id ?? null,
            status: mapStripeStatus(sub.status),
            currentPeriodEnd: sub.current_period_end
              ? new Date((sub.current_period_end as number) * 1000)
              : null,
            cancelAtPeriodEnd: sub.cancel_at_period_end,
          },
        });
        break;
      }

      case 'customer.subscription.deleted': {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const sub = event.data.object as any;
        const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer.id;

        await prisma.subscription.updateMany({
          where: { stripeCustomerId: customerId },
          data: {
            status: 'CANCELED',
            stripeSubscriptionId: null,
            currentPeriodEnd: null,
          },
        });
        break;
      }

      case 'invoice.payment_failed': {
        const invoice = event.data.object;
        const customerId = typeof invoice.customer === 'string'
          ? invoice.customer
          : (invoice.customer as { id: string } | null)?.id ?? '';

        if (customerId) {
          await prisma.subscription.updateMany({
            where: { stripeCustomerId: customerId },
            data: { status: 'PAST_DUE' },
          });
        }
        break;
      }
    }

    return { received: true };
  },
};
