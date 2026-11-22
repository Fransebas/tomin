export class BreakStatement extends Error {
	constructor() {
		super("Break statement encountered");
	}
}


export class ContinueStatement extends Error {
	constructor() {
		super("Continue statement encountered");
	}
}
