import { Value, Variable } from "./Value";

export class ObjectInstance {
    protected values: Map<string, Variable> = new Map<string, Variable>();

    get(name : string) : Value {
        if (!this.values.has(name)) {
            throw new Error(`Variable ${name} doesn't exist`);
        }
        return this.values.get(name)!.value;
    }
}