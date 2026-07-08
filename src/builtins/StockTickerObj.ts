import { ObjectInstance } from "../models/ObjectInstance";

export class StockTickerObj extends ObjectInstance {
    constructor() {
        super();
        this.values.set("price", {
            value: 0,
            isConstant: true
        });
    }
}