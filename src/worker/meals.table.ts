import { MealRecord } from '../common';

export class MealsTable {
  ops() {
    //
  }

  saveMeal(_data: MealRecord) {
    //
  }

  getAllMeal() {
    //
  }

  getMeal(_mealId: string) {
    //
  }

  updateMeal(_updates: { mealId: string; data: Omit<MealRecord, 'mealId'> }) {
    //
  }
}
