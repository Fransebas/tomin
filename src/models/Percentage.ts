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

	// Scale this percentage *by* another, treating the other as a fraction: an 8%
	// weight scaled by 30% is 2.4%. This is the "X% of a Y% slice" operation used
	// to weight a fund's holdings by its allocation — distinct from `multiply`,
	// which multiplies the raw display values (8 * 30 = 240%).
	scaleBy(fraction: Percentage): Percentage {
		return new Percentage(this.value * fraction.getPercentageValue());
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
		// Values >= 1 read best with 2 fixed decimals (30 -> "30%", 30.59 -> "30.59%").
		// Below that, fixed decimals would collapse a tiny weight to "0%", so switch
		// to 2 significant digits to keep it visible (0.0034 -> "0.0034%"). Both paths
		// go through Number() to drop trailing zeros.
		const abs = Math.abs(this.value);
		const formatted =
			abs === 0 || abs >= 1
				? Number(this.value.toFixed(2))
				: Number(this.value.toPrecision(2));
		return `${formatted}%`;
	}
}
