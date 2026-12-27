import { Router } from 'express';
import { body, param, query } from 'express-validator';
import { authenticate, authorize } from '../middleware/auth';
import { checkRecordLimit } from '../middleware/licenseCheck';
import { validateRequest } from '../middleware/validateRequest';
import { MAX_AMOUNT_CENTS } from '../services/linkly/protocol';
import {
  claimReceiptPrint,
  findForCart,
  findForSale,
  finishCart,
  getAttention,
  getConfig,
  getPayment,
  getReturned,
  pressKey,
  recover,
  resolve,
  saveSale,
  startPurchase,
  startRefund,
  testTerminal,
  updateConfig,
} from '../controllers/eftposController';

const router = Router();

router.use(authenticate);

const id = param('id').isUUID();
const cents = (field: string) => body(field).isInt({ min: 1, max: MAX_AMOUNT_CENTS }).toInt();

const saleItems = [
  // Left out from the second card of a split payment on
  body('sale').optional().isObject(),
  body('sale.items').if(body('sale').exists()).isArray({ min: 1, max: 100 }),
  body('sale.items.*.product_id').isUUID(),
  body('sale.items.*.qty').isFloat({ min: 0.001 }),
  body('sale.items.*.unit_price').isFloat({ min: 0 }),
];

// ---------- Till settings ----------
router.get('/config', getConfig);
router.put(
  '/config',
  authorize('admin'),
  [
    body('enabled').isBoolean().toBoolean(),
    body('host').isString().trim().matches(/^[A-Za-z0-9.-]{1,253}$/).withMessage('Enter an IP address or computer name'),
    body('port').isInt({ min: 1, max: 65535 }).toInt(),
    body('receipt_mode').isIn(['0', '1', '7', '9']),
    body('tipping').isBoolean().toBoolean(),
  ],
  validateRequest,
  updateConfig
);
router.post('/test', authorize('admin'), testTerminal);

// ---------- Payments ----------
router.post(
  '/purchases',
  checkRecordLimit('sales'),
  [
    body('client_request_id').isUUID(),
    cents('amount_cents'),
    cents('sale_total_cents'),
    body('sale_uid').isUUID(),
    ...saleItems,
  ],
  validateRequest,
  startPurchase
);
router.post(
  '/refunds',
  authorize('manager', 'admin'),
  [
    body('client_request_id').isUUID(),
    body('original_txn_id').isUUID(),
    body('sale_uid').isUUID(),
    cents('amount_cents'),
    cents('sale_total_cents').optional(),
    ...saleItems,
  ],
  validateRequest,
  startRefund
);
router.get('/attention', getAttention);
router.post('/recover', recover);
router.get(
  '/for-sale',
  [query('sale_id').optional().isUUID(), query('receipt_no').optional().isString().trim().isLength({ max: 50 })],
  validateRequest,
  findForSale
);
router.get('/returned/:id', authorize('manager', 'admin'), [id], validateRequest, getReturned);
router.get('/for-cart/:saleUid', [param('saleUid').isUUID()], validateRequest, findForCart);
router.post(
  '/for-cart/:saleUid/finish',
  [param('saleUid').isUUID(), body('method').isIn(['cash', 'voucher']), cents('amount_cents')],
  validateRequest,
  finishCart
);
router.get('/payments/:id', [id], validateRequest, getPayment);
router.post('/payments/:id/save-sale', [id], validateRequest, saveSale);
router.post(
  '/payments/:id/receipts/:receiptId/print',
  [id, param('receiptId').isInt({ min: 1 })],
  validateRequest,
  claimReceiptPrint
);
router.post(
  '/payments/:id/key',
  [
    id,
    body('key').isIn(['cancel', 'yes', 'no', 'auth']),
    body('data').optional().isString().isLength({ max: 60 }),
  ],
  validateRequest,
  pressKey
);
router.post(
  '/payments/:id/resolve',
  authorize('manager', 'admin'),
  [
    id,
    body('outcome').isIn(['approved', 'declined']),
    body('note').isString().trim().isLength({ min: 5, max: 500 }).withMessage('Explain how the result was confirmed'),
  ],
  validateRequest,
  resolve
);

export default router;
