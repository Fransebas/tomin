import { Arguments, Value } from "./Value";

export abstract class Callable {

    abstract call(args : Arguments) : Value;

    abstract arity() : number;

}