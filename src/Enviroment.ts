import { Value } from "./Interpreter";

export class Enviroment {
    private values: Map<string, Value> = new Map<string, Value>();

    define(name : string, value : Value) {
        this.values.set(name, value);
    }

    get(name : string) : Value {
        if (!this.values.has(name)) {
            throw new Error(`Variable ${name} doesn't exists`);
        }
        return this.values.get(name)!;
    }
}