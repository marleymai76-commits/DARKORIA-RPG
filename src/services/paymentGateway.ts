import type { StoreProduct } from '../data/storeCatalog';

export type PaymentProviderId = 'simulation' | 'pix' | 'mercadopago' | 'stripe' | 'google_play';

export interface PaymentInitRequest {
  orderId: string;
  uid: string;
  product: StoreProduct;
  isAdminOrLocalTest: boolean;
}

export interface PaymentInitResponse {
  ok: boolean;
  provider: PaymentProviderId;
  approvedImmediately: boolean;
  externalRef?: string;
  checkoutUrl?: string;
  pixQrCode?: string;
  message: string;
}

export interface PaymentGatewayAdapter {
  readonly provider: PaymentProviderId;
  initiatePayment: (req: PaymentInitRequest) => Promise<PaymentInitResponse>;
}

function getConfiguredProvider(): PaymentProviderId {
  const raw = String(
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env
      ?.VITE_PAYMENT_PROVIDER ?? ''
  )
    .trim()
    .toLowerCase();
  if (raw === 'pix' || raw === 'mercadopago' || raw === 'stripe' || raw === 'google_play') {
    return raw;
  }
  return 'simulation';
}

export function isLocalTestEnvironment(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host.endsWith('.run.app')
  );
}

const simulationGateway: PaymentGatewayAdapter = {
  provider: 'simulation',
  async initiatePayment(req) {
    if (!req.isAdminOrLocalTest && req.product.currency === 'BRL') {
      return {
        ok: false,
        provider: 'simulation',
        approvedImmediately: false,
        message:
          'Gateway de pagamento real ainda não configurado para compras em BRL. A simulação é restrita a testes locais ou administrador.',
      };
    }
    return {
      ok: true,
      provider: 'simulation',
      approvedImmediately: true,
      externalRef: `SIM-${req.orderId}`,
      message:
        req.product.currency === 'BRL'
          ? 'Pagamento aprovado em modo de teste/admin.'
          : 'Compra com moeda do jogo aprovada.',
    };
  },
};

function createExternalWebhookGateway(
  provider: Exclude<PaymentProviderId, 'simulation'>
): PaymentGatewayAdapter {
  return {
    provider,
    async initiatePayment(req) {
      // Se for moeda interna (Ouro/Cristais), confirma internamente sem acionar gateway externo
      if (req.product.currency !== 'BRL') {
        return {
          ok: true,
          provider,
          approvedImmediately: true,
          externalRef: `GAME-${req.orderId}`,
          message: 'Compra com moeda do jogo confirmada.',
        };
      }

      // Google Play Billing nativo (WebView Android)
      if (provider === 'google_play' && window.DarkoriaPlayBilling?.purchaseSku) {
        const res = await window.DarkoriaPlayBilling.purchaseSku(req.product.id);
        if (!res.ok || !res.purchaseToken) {
          return {
            ok: false,
            provider,
            approvedImmediately: false,
            message: res.error ?? 'Compra cancelada na Google Play.',
          };
        }
        return {
          ok: true,
          provider,
          approvedImmediately: true,
          externalRef: res.orderId ?? res.purchaseToken,
          message: 'Pagamento confirmado pela Google Play.',
        };
      }

      // Ponto de integração pronto para Pix / Mercado Pago / Stripe via endpoint backend/webhook
      const webhookEndpoint = String(
        (import.meta as unknown as { env?: Record<string, string | undefined> }).env
          ?.VITE_PAYMENT_CHECKOUT_URL ?? ''
      ).trim();

      if (webhookEndpoint) {
        const res = await fetch(webhookEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            orderId: req.orderId,
            uid: req.uid,
            productId: req.product.id,
            amountBrl: req.product.priceAmount,
            provider,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            checkoutUrl?: string;
            pixQrCode?: string;
            externalRef?: string;
            approved?: boolean;
          };
          return {
            ok: true,
            provider,
            approvedImmediately: Boolean(data.approved),
            externalRef: data.externalRef,
            checkoutUrl: data.checkoutUrl,
            pixQrCode: data.pixQrCode,
            message: data.approved
              ? 'Pagamento confirmado pelo gateway.'
              : 'Pedido criado e aguardando confirmação do pagamento.',
          };
        }
      }

      if (req.isAdminOrLocalTest) {
        return {
          ok: true,
          provider,
          approvedImmediately: true,
          externalRef: `TEST-${provider.toUpperCase()}-${req.orderId}`,
          message: `[Teste/Admin] Pedido aprovado localmente (${provider}).`,
        };
      }

      return {
        ok: true,
        provider,
        approvedImmediately: false,
        message: `Pedido registrado como pendente. Configure o checkout/webhook de ${provider.toUpperCase()} para aprovação automática.`,
      };
    },
  };
}

export function getActivePaymentGateway(): PaymentGatewayAdapter {
  const provider = getConfiguredProvider();
  if (provider === 'simulation') return simulationGateway;
  return createExternalWebhookGateway(provider);
}
