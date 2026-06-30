import { Value } from "./Interpreter";

interface Variable {
    value: Value;
    isConstant: boolean;
}

export class Enviroment {
    private values: Map<string, Variable> = new Map<string, Variable>();

    define(name : string, value : Value, isConstant : boolean = false) {
        if (this.values.get(name)?.isConstant) {
            throw new Error(`Cannot reassign constant '${name}'`);
        }
        this.values.set(name, {
            value,
            isConstant
        });
    }

    get(name : string) : Value {
        if (!this.values.has(name)) {
            throw new Error(`Variable ${name} doesn't exist`);
        }
        return this.values.get(name)!.value;
    }
}