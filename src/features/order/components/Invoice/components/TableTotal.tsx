import { StyleSheet, Text, View } from '@react-pdf/renderer';
import { FC, useContext } from 'react';
import { OrderContext } from 'src/features/order/context/OrderContext';

const styles = StyleSheet.create({
  total: {
    marginTop: 12,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#d1d5db',
    fontSize: 11,
    fontFamily: 'Lato Bold',
    fontWeight: 'bold',
    textAlign: 'right',
    color: '#111827'
  }
});

const TableTotal: FC = () => {
  const { orderInvoice } = useContext(OrderContext);
  if (!orderInvoice?.orderService?.length) return null;

  const total = orderInvoice.orderService.reduce((sum, item) => sum + item.price * item.quantity, 0);

  return (
    <View style={styles.total} wrap={false}>
      <Text>{`Total: $${total.toFixed(2)}`}</Text>
    </View>
  );
};

export default TableTotal;
