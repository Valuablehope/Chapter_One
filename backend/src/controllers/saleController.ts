import { Request, Response, NextFunction } from 'express';
import { SaleModel, CreateSaleData, SaleFilters, UpdateSaleData } from '../models/SaleModel';
import { CustomError, asyncHandler } from '../middleware/errorHandler';
import { logger } from '../utils/logger';
import { EftposModel } from '../models/EftposModel';
import { scheduleSnapshotPush } from '../services/dashboardSnapshotService';

/** Checks a sale sent by the POS screens and keeps only the known fields. */
export function parseSaleInput(input: any): CreateSaleData {
  const { customer_id, items, payments, discount_rate, delivery_charge, grand_total_lbp, client_sale_id, restaurant_context } = input;

  // Validate input
  if (!items || !Array.isArray(items) || items.length === 0) {
    throw new CustomError('Sale must have at least one item', 400);
  }

  if (!payments || !Array.isArray(payments) || payments.length === 0) {
    throw new CustomError('Sale must have at least one payment', 400);
  }

  // Validate items with better error messages
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (!item.product_id) {
      throw new CustomError(`Item ${i + 1}: product_id is required`, 400);
    }
    if (item.qty === undefined || item.qty === null) {
      throw new CustomError(`Item ${i + 1}: qty is required`, 400);
    }
    if (item.qty <= 0) {
      throw new CustomError(`Item ${i + 1}: quantity must be greater than 0`, 400);
    }
    if (item.unit_price === undefined || item.unit_price === null) {
      throw new CustomError(`Item ${i + 1}: unit_price is required`, 400);
    }
    if (item.unit_price < 0) {
      throw new CustomError(`Item ${i + 1}: unit price cannot be negative`, 400);
    }
  }

  // Validate payments
  for (const payment of payments) {
    if (!payment.method || payment.amount == null) {
      throw new CustomError('Each payment must have method and amount', 400);
    }
    if (payment.method !== 'other' && payment.amount <= 0) {
      throw new CustomError('Payment amount must be greater than 0', 400);
    }
  }

  return {
    customer_id,
    items,
    payments,
    discount_rate,
    delivery_charge,
    grand_total_lbp,
    client_sale_id,
    restaurant_context,
  };
}

/** A sale paid through the card terminal can only be undone by refunding the card. */
async function requireNoCardTerminalPayment(saleId: string): Promise<void> {
  if (await EftposModel.saleHasPayment(saleId)) {
    throw new CustomError(
      'This sale was paid on the card terminal, so it cannot be changed here. Return the items at the till and refund the card instead.',
      409
    );
  }
}

// Create sale
export const createSale = asyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    const userId = (req as any).user?.userId;
    if (!userId) {
      throw new CustomError('User not authenticated', 401);
    }

    const saleData = parseSaleInput(req.body);

    // Taking cash as well would charge the customer twice
    if (saleData.client_sale_id && (await EftposModel.findBlockingPayment(saleData.client_sale_id))) {
      throw new CustomError('This sale has a card payment that is approved or not confirmed yet. Finish that payment first.', 409);
    }

    const sale = await SaleModel.create(userId, saleData);

    logger.info(`Sale created: ${sale.receipt_no} by user ${userId}`);
    scheduleSnapshotPush();

    res.status(201).json({
      success: true,
      data: sale,
    });
  }
);

// Get all sales with filters
export const getSales = asyncHandler(async (req: Request, res: Response) => {
  const filters: SaleFilters = {
    search: req.query.search as string,
    status: req.query.status as any,
    customer_id: req.query.customer_id as string,
    store_id: req.query.store_id as string,
    start_date: req.query.start_date as string,
    end_date: req.query.end_date as string,
    page: req.query.page ? parseInt(req.query.page as string, 10) : undefined,
    limit: req.query.limit ? parseInt(req.query.limit as string, 10) : undefined,
  };

  const result = await SaleModel.findAll(filters);
  res.json({
    success: true,
    data: result.data,
    pagination: result.pagination,
  });
});

// Get sale by ID
export const getSaleById = asyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    const { id } = req.params;

    const sale = await SaleModel.findById(id);

    if (!sale) {
      throw new CustomError('Sale not found', 404);
    }

    res.status(200).json({
      success: true,
      data: sale,
    });
  }
);

// Update sale
export const updateSale = asyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    const userId = (req as any).user?.userId;
    if (!userId) {
      throw new CustomError('User not authenticated', 401);
    }

    const { id } = req.params;
    const { customer_id, items, payments, discount_rate, delivery_charge } = req.body;

    // Validate items if provided
    if (items && Array.isArray(items)) {
      if (items.length === 0) {
        throw new CustomError('Sale must have at least one item', 400);
      }
      for (const item of items) {
        if (!item.product_id || !item.qty || !item.unit_price) {
          throw new CustomError('Each item must have product_id, qty, and unit_price', 400);
        }
        if (item.qty <= 0) {
          throw new CustomError('Item quantity must be greater than 0', 400);
        }
        if (item.unit_price < 0) {
          throw new CustomError('Item unit price cannot be negative', 400);
        }
      }
    }

    // Validate payments if provided
    if (payments && Array.isArray(payments)) {
      if (payments.length === 0) {
        throw new CustomError('Sale must have at least one payment', 400);
      }
      for (const payment of payments) {
        if (!payment.method || payment.amount == null) {
          throw new CustomError('Each payment must have method and amount', 400);
        }
        if (payment.method !== 'other' && payment.amount <= 0) {
          throw new CustomError('Payment amount must be greater than 0', 400);
        }
      }
    }

    if (items || payments || discount_rate !== undefined || delivery_charge !== undefined) {
      await requireNoCardTerminalPayment(id);
    }

    const updateData: UpdateSaleData = {
      customer_id,
      items,
      payments,
      discount_rate,
      delivery_charge,
    };

    const sale = await SaleModel.update(id, userId, updateData);

    logger.info(`Sale updated: ${sale.receipt_no} by user ${userId}`);

    res.json({
      success: true,
      data: sale,
    });
  }
);

// Cancel sale
export const cancelSale = asyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    const userId = (req as any).user?.userId;
    if (!userId) {
      throw new CustomError('User not authenticated', 401);
    }

    const { id } = req.params;

    await requireNoCardTerminalPayment(id);
    const sale = await SaleModel.cancel(id, userId);

    logger.info(`Sale cancelled: ${sale.receipt_no} by admin user ${userId}`);

    res.json({
      success: true,
      data: sale,
    });
  }
);

// Delete sale (admin only)
export const deleteSale = asyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    const userId = (req as any).user?.userId;
    if (!userId) {
      throw new CustomError('User not authenticated', 401);
    }

    const { id } = req.params;

    await requireNoCardTerminalPayment(id);
    await SaleModel.deleteSale(id);

    logger.info(`Sale ${id} permanently deleted by admin user ${userId}`);

    res.json({
      success: true,
      message: 'Sale permanently deleted',
    });
  }
);











