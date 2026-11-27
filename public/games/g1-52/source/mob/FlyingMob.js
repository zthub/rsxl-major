import Mob          from "./Mob.js";



/**
 * Defender Flying Mob
 * @extends {Mob}
 */
export default class FlyingMob extends Mob {

    /**
     * Defender Flying Mob constructor
     * @param {Object} data
     */
    constructor(data) {
        super();

        this.name      = "飞行怪";
        this.slogan    = "直线飞越";
        this.text      = "无视障碍直接飞向终点";
        this.color     = "rgb(192, 169, 46)";

        this.interval  = 400;
        this.amount    = 10;
        this.bosses    = 1;
        this.lifeMult  = 0.5;
        this.baseSpeed = 1;
        this.money     = 1;
        this.defense   = 0;
        this.isFlyer   = true;
        this.content   = `
            <div class="flying-mob"></div>
            <div class="flying-shadow"></div>
        `;

        this.init(data);
    }
}
