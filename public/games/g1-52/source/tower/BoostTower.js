import Tower        from "./Tower.js";



/**
 * Defender Boost Tower
 * @extends {Tower}
 */
export default class BoostTower extends Tower {

    /**
     * Defender Boost Tower constructor
     * @param {Number} id
     * @param {Number} row
     * @param {Number} col
     * @param {Number} boardSize
     */
    constructor(id, row, col, boardSize) {
        super();

        this.type    = "Boost";
        this.name    = "增益塔";
        this.text    = "提升周围防御塔的攻击伤害";
        this.levels  = 5;
        this.size    = 2;
        this.boosts  = true;

        this.costs   = [ 100, 200, 300, 400, 500 ];
        this.damages = [  10,  20,  30,  40,  50 ];
        this.ranges  = [  75,  75,  75,  75,  75 ];
        this.speeds  = [   0,   0,   0,   0,   0 ];

        this.init(id, row, col, boardSize);
    }
}
