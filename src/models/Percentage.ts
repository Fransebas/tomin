export class Percentage {

    constructor(
        private value: number
    ) {
        this.value = value;
    }

    getValue(): number {
        return this.value;
    }

    isBounded(): boolean {
        return this.value >= 0 && this.value <= 100;
    }

    toString(): string {
        return `${this.value}%`;
    }
}