import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ name: 'employee_balances' })
@Index(['employeeId', 'locationId'], { unique: true })
export class BalanceEntity {
  @PrimaryGeneratedColumn('increment')
  id: number;

  @Column({ type: 'int' })
  employeeId: number;

  @Column({ type: 'int' })
  locationId: number;

  @Column({ type: 'int', default: 0 })
  balanceDays: number;
}
