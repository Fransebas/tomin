export enum PercentageConstants {
	ALL = "ALL%",
}

export class Percentage {

	// tolerance in fractional terms (0..1); tune as needed
	static readonly EPSILON = 1e-4;

	static isNegligible(fraction: number): boolean {
		return Math.abs(fraction) < Percentage.EPSILON;
	}

	static add(left : Percentage, right : Percentage) : Percentage {
		return new Percentage(left.getValue() + right.getValue())
	}

	static subtract(left : Percentage, right : Percentage) : Percentage {
		return new Percentage(left.getValue() - right.getValue())
	}

	static multiply(left : Percentage, right : Percentage) : Percentage {
		return new Percentage(left.getValue() * right.getValue())
	}

	static divide(left : Percentage, right : Percentage) : Percentage {
		return new Percentage(left.getValue() / right.getValue())
	}

	isNegligible(): boolean {
		return Percentage.isNegligible(this.getPercentageValue());
	}

	constructor(private value: number) {
		this.value = value;
	}

	getValue(): number {
		return this.value;
	}

	getPercentageValue(): number {
		return this.value / 100.0;
	}

	isBounded(): boolean {
		return this.value >= 0 && this.value <= 100;
	}

	toString(): string {
		return `${this.value}%`;
	}
}
