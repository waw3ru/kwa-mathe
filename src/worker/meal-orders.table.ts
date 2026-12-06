import { MealOrderRecord, MealRecord } from '../common';

export class MealOrdersTable {
  ops() {
    //
  }

  addMealOrder(_order: MealOrderRecord) {
    //
  }

  getAllMealOrders(): void {
    //
  }

  getMealOrder(): void {
    //
  }

  updateMealOrder(_data: {
    orderId: string;
    data: Omit<MealRecord, 'orderId' | 'status'>;
  }) {
    //
  }

  updateMealOrderStatus(_data: Pick<MealOrderRecord, 'orderId' | 'status'>) {
    //
  }
}
